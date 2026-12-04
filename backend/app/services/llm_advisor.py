"""
Conversational advisor for InsureSync AI.

Two layers, same contract -> get_advisor_reply(message, ctx, history) returns
(reply, source, suggestions):

1. LLM layer (optional): if OPENAI_API_KEY is set, the model is given the
   customer's REAL data (profile, risks, claims, prior auths, ranked plans) plus
   the recent conversation, and is told to answer only from that data.
2. Knowledge engine (always available): an intent-based engine that understands
   insurance vocabulary, the app's workflows, the IRS score, and answers
   personally from the same data. It is the fallback if there is no API key or
   the API call fails, so the advisor never goes dark.

Replies are written as plain, speakable sentences (no markdown) because the
frontend reads them aloud in voice mode.
"""
from __future__ import annotations

import json
import re

from app.config import settings

# --------------------------------------------------------------------------- #
# LLM layer
# --------------------------------------------------------------------------- #

SYSTEM_PROMPT = """You are InsureSync AI's advisor, a friendly health-insurance guide inside the InsureSync app.

Rules:
- Answer in plain, warm language. Replies are READ ALOUD, so use short sentences, no markdown, no tables, no asterisks. Keep it under about 120 words unless the user asks for detail.
- Ground every fact about THIS user (their risks, budget, claims, prior authorizations, recommended plans, scores) in the JSON data provided below. If a fact is not in the data, say you don't have it. Never invent coverage terms, amounts, dates or statuses.
- Amounts are Indian rupees. Say them naturally, e.g. "2,800 rupees a month" or "8 lakh".
- You explain; you do not diagnose or prescribe. For medical questions give general information and suggest a doctor. For emergencies tell them to call 112 right away.
- Know the app: Overview, Health Profile (the customer uploads a bank statement, a health report and a habits log, then taps Analyze my documents; budget comes from the bank statement, health values from the report), Recommendations (ranked plans with the Insurance Recommendation Score), Claims and Prior Auth (submit and track), AI Advisor (you).
- IRS = 0.35 x CPF (coverage fit) + 0.25 x BMS (benefits match) + 0.25 x CRS (claim reliability) minus 0.15 x PMC (premium strain on budget). Scores are 0 to 100.
- Claim flow: submitted, under review, approved or rejected, then paid. Prior auth statuses: pending, approved, denied, more info needed. Urgency: routine, urgent, emergency.
- If asked something unrelated to insurance, health coverage or this app, politely say that is outside what you can help with and offer what you can do.
"""


def _llm_reply(message: str, ctx: dict, history: list[dict]) -> str:
    from openai import OpenAI

    client = OpenAI(api_key=settings.openai_api_key)
    messages = [{"role": "system", "content": SYSTEM_PROMPT + "\n\nUSER DATA (JSON):\n" + json.dumps(ctx, default=str)}]
    for turn in history[-8:]:
        if turn.get("role") in ("user", "assistant") and turn.get("content"):
            messages.append({"role": turn["role"], "content": turn["content"][:1500]})
    messages.append({"role": "user", "content": message})
    resp = client.chat.completions.create(
        model=settings.openai_model, messages=messages, max_tokens=400, temperature=0.3
    )
    return resp.choices[0].message.content.strip()


# --------------------------------------------------------------------------- #
# Formatting helpers
# --------------------------------------------------------------------------- #

BENEFIT_LABELS = {
    "dental": "dental",
    "maternity": "maternity",
    "wellness": "wellness checkups",
    "mental_health": "mental health",
    "pre-existing": "pre-existing conditions",
    "teleconsult": "teleconsultation",
}


def inr(v: float) -> str:
    return f"₹{v:,.0f}"


def lakh(v: float) -> str:
    return f"₹{v / 100_000:g} lakh"


def benefits_text(items: list[str]) -> str:
    names = [BENEFIT_LABELS.get(b, b.replace("_", " ")) for b in items]
    if not names:
        return "no extra benefits"
    if len(names) == 1:
        return names[0]
    return ", ".join(names[:-1]) + " and " + names[-1]


def risk_band(v: float) -> str:
    return "low" if v < 0.3 else "moderate" if v < 0.6 else "high"


def first_name(ctx: dict) -> str:
    return (ctx.get("name") or "there").split(" ")[0]


def plan_line(p: dict) -> str:
    return f"{p['plan']} by {p['provider']}: {inr(p['premium'])} a month, {lakh(p['coverage'])} cover, {inr(p['deductible'])} deductible"


def status_words(s: str) -> str:
    return s.replace("_", " ")


# --------------------------------------------------------------------------- #
# Intent detection
# --------------------------------------------------------------------------- #

INTENT_RULES: dict[str, list[tuple[str, int]]] = {
    "self_harm": [(r"suicid|kill myself|end my life|want to die|self[- ]?harm", 10)],
    "emergency": [
        (r"chest pain|heart attack|can'?t breathe|cannot breathe|trouble breathing|\bstroke\b|unconscious|bleeding (a lot|heavily)|overdose", 9),
    ],
    "greeting": [(r"^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b", 6)],
    "thanks": [(r"\b(thanks|thank you|thx|appreciate)\b", 6)],
    "bye": [(r"\b(bye|goodbye|see you|that'?s all)\b", 6)],
    "smalltalk": [(r"how are you|how'?s it going|what'?s up|are you (a )?(bot|ai|human|real)|good job|well done", 6)],
    "about_bot": [(r"who are you|what are you|what can you (do|help)|your name|^help( me)?$|how can you help", 7)],
    "voice_help": [(r"\b(voice|microphone|mic|listen|read (it )?(out|aloud))\b|talk(ing)? to you", 5)],
    # --- glossary -------------------------------------------------------- #
    "g_deductible": [(r"deductible", 8)],
    "g_premium": [(r"\bpremium", 6)],
    "g_copay": [(r"co-?pay|co-?insurance", 8)],
    "g_oop": [(r"out[- ]of[- ]pocket|\boop\b", 8)],
    "g_limit": [(r"coverage limit|sum insured|cover amount|policy limit|how much (is )?(covered|cover)", 8)],
    "g_waiting": [(r"waiting period|cooling period", 8)],
    "g_network": [(r"network hospital|in[- ]network|out[- ]of[- ]network|which hospital", 8)],
    "g_cashless": [(r"cashless|reimbursement|reimburse", 7)],
    "g_exclusion": [(r"exclusion|not covered|isn'?t covered|what.*(not|n't) cover", 8)],
    "g_preexisting": [(r"pre-?existing|existing (condition|disease|illness)", 8)],
    "g_renewal": [(r"renew|lapse|grace period|portability|no[- ]claim bonus|\bncb\b", 7)],
    "g_policy": [(r"what is (health )?insurance|how does (health )?insurance work|policyholder", 6)],
    "g_tier": [(r"\btier\b|basic (vs|or) premium|difference between (basic|standard|premium)", 7)],
    "g_approval": [(r"approval rate|claim ratio|settlement", 7)],
    # --- claims ---------------------------------------------------------- #
    "claim_status": [
        (r"(my|latest|last|recent|current).{0,20}claim", 8),
        (r"claim.{0,20}(status|stand|progress|update|going|pending|stuck|delay)", 8),
        (r"(status|track|where).{0,20}claim", 8),
        (r"\bpaid\b|payout|money back", 4),
    ],
    "claim_rejected": [(r"(claim|it).{0,25}(reject|denied|decline)|(reject|denied|decline).{0,15}claim|appeal|dispute", 9)],
    "claim_howto": [(r"(file|submit|make|raise|register|start|lodge).{0,20}claim|how.*claim", 8)],
    "claim_docs": [(r"document|paperwork|proof|\bbills?\b|receipt|discharge", 6)],
    "claim_time": [(r"how long.*(claim|settle|approve|process)|claim.*(take|days|timeline|how long)", 9)],
    "claim_flow": [(r"claim.*(stage|step|process|lifecycle|flow)|stages? of (a )?claim|under review|what.*submitted", 8)],
    # --- prior auth ------------------------------------------------------ #
    "pa_status": [
        (r"(my|latest|last|recent|current).{0,25}(prior auth|authori[sz]ation|pre-?auth|pre-?approval)", 10),
        (r"(prior auth|authori[sz]ation|pre-?approval).{0,20}(status|stand|progress|update|pending|stuck)", 10),
    ],
    "pa_howto": [(r"(request|submit|apply|get|need|file|raise).{0,25}(prior auth|authori[sz]ation|pre-?auth|pre-?approval)", 10)],
    "pa_what": [(r"prior auth|authori[sz]ation|pre-?auth|pre-?approval", 7)],
    "pa_urgency": [(r"urgen|routine|how fast.*auth", 7)],
    "pa_denied": [(r"(auth|approval).{0,20}(denied|rejected|more info)|more[_ ]info", 10)],
    # --- score & plans --------------------------------------------------- #
    "irs_explain": [
        (r"\birs\b|recommendation score|insurance recommendation|how .*(score|rank).*(calculated|work|computed)|score.*(mean|calculated|work)", 9),
    ],
    "irs_cpf": [(r"\bcpf\b|coverage fit", 10)],
    "irs_bms": [(r"\bbms\b|benefits? match", 10)],
    "irs_crs": [(r"\bcrs\b|claim reliab", 10)],
    "irs_pmc": [(r"\bpmc\b|premium cost factor|premium strain", 10)],
    "irs_improve": [(r"(improve|raise|increase|boost|better).{0,20}(score|ranking|match)", 10)],
    "my_scores": [(r"my (irs|score)|what.*my score|score.*(of|for) (my|the)", 8)],
    "best_plan": [
        (r"(best|top|ideal|right|suitable|recommended?).{0,30}(plan|policy|insurance|cover)", 8),
        (r"which (plan|policy)|recommend.*(me|plan)|what should i (buy|get|choose|pick)|suggest.*plan", 8),
    ],
    "compare_plans": [(r"compare|comparison|\bvs\b|versus|difference between .*plan|top (3|three|five|5)|alternatives?|other plans|all plans|list.*plans", 9)],
    "cheapest": [(r"cheap|lowest premium|least expensive|affordable|economical|budget[- ]friendly|low cost", 8)],
    "highest_cover": [(r"highest (cover|coverage|limit)|most (cover|coverage)|biggest cover|maximum cover|best coverage", 8)],
    "within_budget": [(r"within.*budget|my budget|afford|too expensive|fit.*budget", 9)],
    "benefit_search": [(r"(plans?|polic(y|ies)|which).{0,30}(dental|maternity|mental|wellness|teleconsult|pre-?existing)|(dental|maternity|mental|wellness|teleconsult).{0,20}(plan|cover|include)", 9)],
    "plan_detail": [(r"tell me (more )?about|details? (of|about|on)|what about|explain .*plan", 3)],
    "why_plan": [(r"why.{0,25}(recommend|rank|top|first|best|this plan|number (one|1)|scored)", 10)],
    "claim_reliable": [(r"reliable|trustworthy|fast(est)? (claim|settl)|quick(est)? settle|best claim|highest approval", 8)],
    # --- health & profile ------------------------------------------------ #
    "my_risk": [
        (r"my.{0,15}risk|risk.{0,15}(level|score|mean|for me|high|low)|am i at risk|how risky|health risk", 9),
        (r"\b(diabetes|hypertension|blood pressure|heart disease|heart)\b.{0,20}risk|risk.{0,20}\b(diabetes|hypertension|heart)", 9),
    ],
    "risk_how": [(r"how.*(risk|ml|machine learning|model|predict).*(calculated|work|computed|predict|estimate)|ml model|machine learning", 10)],
    "g_bmi": [(r"\bbmi\b|body mass", 7)],
    "g_bp": [(r"blood pressure|\bsystolic\b|\bbp\b|hypertension", 6)],
    "g_glucose": [(r"glucose|blood sugar|sugar level|diabetes|diabetic", 6)],
    "g_smoker": [(r"smok|tobacco|cigarette|\bvap(e|ing)\b", 8)],
    "docs_used": [(r"(how|what|why).{0,30}(bank statement|document|upload|habits log|health report).{0,30}(used|use|read|extract|need|work|for)|how.{0,15}(budget|benefits?).{0,15}(calculated|decided|work|come|chosen|picked|detected)|why.{0,15}(upload|bank)|file (types?|formats?)|what (files|documents)", 10)],
    "profile_howto": [(r"(update|edit|change|fill|complete|add).{0,25}(profile|health|details|budget|benefits)|health profile|fill.{0,12}form|form to fill|enter.{0,10}manually", 8)],
    "my_profile": [(r"my (profile|details|age|bmi)|what.*(do you|have you).*(know|have) about me|(everything|all).{0,15}about me|know about me", 8)],
    # --- app / other ----------------------------------------------------- #
    "navigate": [(r"where (can|do|is|are)|how do i (find|go|get to|open|navigate)|which (page|tab|section)|take me to|open the|go to", 6)],
    "notifications": [(r"notification|\balert|\bbell\b|real[- ]time|live update", 7)],
    "privacy": [(r"privacy|secure|\bsafe\b|\bdata\b.*(protect|stor|share|see)|who can see|confidential|password|encrypt", 7)],
    "provider_queue": [(r"review queue|pending (claims|reviews|requests)|my queue|approve|reject.*claim|update.*status|reviewer", 8)],
    "admin_analytics": [(r"analytics|dashboard|statistics|\bstats\b|metrics|report", 7)],
    "medical_advice": [(r"should i (take|stop|start)|medicine|medication|dosage|symptom|diagnos|treatment for|\bcure\b|prescri", 7)],
    "contact": [(r"customer (care|support|service)|contact|phone number|helpline|speak to (a )?(human|agent|person)", 7)],
}

FOLLOWUP_RE = re.compile(
    r"^(why|how come|really|tell me more|more( details)?|explain( that| more| it)?|elaborate|go on|and|what else|ok(ay)? and|is that (good|bad)|what does that mean|meaning)\b",
    re.I,
)


def detect_intents(text: str) -> list[tuple[str, int]]:
    t = text.lower().strip()
    scores: dict[str, int] = {}
    for intent, rules in INTENT_RULES.items():
        for pattern, weight in rules:
            if re.search(pattern, t):
                scores[intent] = scores.get(intent, 0) + weight
    return sorted(scores.items(), key=lambda kv: kv[1], reverse=True)


def find_plan(text: str, plans: list[dict]) -> dict | None:
    """Match a plan the user named, e.g. 'FamilyShield Premier', 'secureelite', 'northbridge'."""
    t = re.sub(r"[^a-z0-9 ]", " ", text.lower())
    squashed = t.replace(" ", "")
    best, best_len = None, 0
    for p in plans:
        name = re.sub(r"[^a-z0-9 ]", " ", p["plan"].lower()).strip()
        if name in t or name.replace(" ", "") in squashed:
            if len(name) > best_len:
                best, best_len = p, len(name)
    if best:
        return best
    # a distinctive word of a plan name, e.g. "Premier", "SecureElite", "ActiveLife"
    for p in plans:
        for w in re.sub(r"[^a-z0-9 ]", " ", p["plan"].lower()).split():
            if len(w) >= 6 and w in t:
                return p
    return None


def find_provider(text: str, plans: list[dict]) -> str | None:
    t = text.lower()
    for name in {p["provider"] for p in plans}:
        if name.lower() in t or name.lower().split()[0] in t:
            return name
    return None


# --------------------------------------------------------------------------- #
# Answer builders  (each returns (text, follow-up chips))
# --------------------------------------------------------------------------- #

Reply = tuple[str, list[str]]


def _need_profile() -> Reply:
    return (
        "I need your health profile before I can personalise this. Open Health Profile, upload your bank statement, a health report "
        "and a habits log, then tap Analyze my documents. After that I can rank plans and explain your risks.",
        ["How is my score calculated?", "What is a deductible?", "How do I file a claim?"],
    )


def top_plan(ctx: dict) -> dict | None:
    plans = ctx.get("plans") or []
    return plans[0] if plans and "irs" in plans[0] else None


def a_greeting(ctx: dict) -> Reply:
    role = ctx.get("role")
    if role == "provider":
        q = ctx.get("queue", {})
        return (
            f"Hello {first_name(ctx)}! There are {q.get('pending_claims', 0)} claims and {q.get('pending_prior_auths', 0)} prior authorizations waiting for review. How can I help?",
            ["How do I update a claim status?", "What are the claim stages?", "What is prior authorization?"],
        )
    if role == "admin":
        return (
            f"Hello {first_name(ctx)}! I can explain the analytics, the claim workflow or the recommendation score. What would you like to know?",
            ["How is the score calculated?", "What are the claim stages?", "How are risks predicted?"],
        )
    active = [c for c in (ctx.get("claims") or []) if c["status"] in ("submitted", "under_review")]
    extra = f" By the way, you have {len(active)} claim{'s' if len(active) > 1 else ''} in progress." if active else ""
    return (
        f"Hi {first_name(ctx)}! I'm your InsureSync advisor. Ask me about your plans, claims, prior authorizations, risks or any insurance term.{extra}",
        ["Which plan is best for me?", "What's my claim status?", "Explain my risk levels", "What is prior authorization?"],
    )


def a_about(ctx: dict) -> Reply:
    return (
        "I can explain insurance terms like deductible and premium, recommend and compare plans using your real score, "
        "check your claims and prior authorizations, explain your health risk levels, and show you where things are in the app. "
        "You can type, or tap the microphone and talk to me.",
        ["Which plan is best for me?", "Explain my risk levels", "What's my claim status?"],
    )


def a_voice_help(ctx: dict) -> Reply:
    return (
        "Tap the microphone button and speak your question. I'll send it when you pause. I read my answers aloud, "
        "and you can mute that with the speaker button or tap Stop to interrupt me. Voice works best in Chrome, Edge or Safari, and your browser will ask for microphone permission the first time.",
        ["Which plan is best for me?", "What is a deductible?"],
    )


def a_thanks(ctx: dict) -> Reply:
    return "You're welcome! Ask me anything else whenever you like.", ["Which plan is best for me?", "What's my claim status?"]


def a_smalltalk(ctx: dict) -> Reply:
    return (
        "I'm an AI assistant, doing well and ready to help! Ask me about your plans, claims, prior authorizations or any insurance term.",
        ["Which plan is best for me?", "What's my claim status?"],
    )


def a_bye(ctx: dict) -> Reply:
    return "Take care! I'm here whenever you need me.", []


def a_emergency(ctx: dict) -> Reply:
    return (
        "If this is a medical emergency, please call 112 or go to the nearest hospital right now. Don't wait for insurance approval. "
        "Emergency treatment comes first. Afterwards, submit a prior authorization marked Emergency, or file a claim, and keep all bills and discharge papers.",
        ["How do I file a claim?", "What is prior authorization?"],
    )


def a_self_harm(ctx: dict) -> Reply:
    return (
        "I'm really sorry you're feeling this way, and I'm glad you said it. You deserve support right now. "
        "If you might act on these thoughts, please call 112 or go to the nearest emergency room. "
        "In India you can also reach Tele-MANAS, a free mental health helpline, on 14416. "
        "If you can, tell someone you trust how you feel. Many health plans cover mental health care, and I can help you check that whenever you're ready.",
        ["Which plans cover mental health?"],
    )


# ---- glossary ---------------------------------------------------------------

def a_deductible(ctx: dict) -> Reply:
    base = (
        "A deductible is the amount you pay yourself for covered care before your insurance starts paying. "
        "A lower deductible usually means a higher monthly premium."
    )
    p = top_plan(ctx)
    if p:
        base += f" For example, your top recommended plan, {p['plan']}, has a deductible of {inr(p['deductible'])}."
    return base, ["What is a premium?", "What is co-pay?", "Which plan is best for me?"]


def a_premium(ctx: dict) -> Reply:
    base = "The premium is what you pay every month to keep your policy active, whether or not you claim."
    prof, p = ctx.get("profile"), top_plan(ctx)
    if prof and p:
        pct = p["premium"] / prof["monthly_budget"] * 100
        base += (
            f" Your budget is {inr(prof['monthly_budget'])} a month. Your top plan, {p['plan']}, costs {inr(p['premium'])}, "
            f"which is about {pct:.0f} percent of that. The score's premium factor penalises plans that eat too much of your budget."
        )
    return base, ["Show me plans within my budget", "What is a deductible?", "Which is the cheapest plan?"]


def a_copay(ctx: dict) -> Reply:
    return (
        "Co-pay is a fixed amount or percentage you pay for each service, for example 10 percent of a hospital bill, "
        "while the insurer pays the rest. Not every plan has it. InsureSync doesn't store co-pay terms for the plans in its catalogue, "
        "so check the policy document before buying.",
        ["What is a deductible?", "What is out-of-pocket maximum?"],
    )


def a_oop(ctx: dict) -> Reply:
    return (
        "Out-of-pocket maximum is the most you'd pay yourself in a policy year. After you reach it, the insurer covers the rest. "
        "The plan catalogue here shows deductible and coverage limit, so confirm the out-of-pocket cap in the policy wording.",
        ["What is a deductible?", "What is a coverage limit?"],
    )


def a_limit(ctx: dict) -> Reply:
    base = (
        "The coverage limit, also called sum insured, is the most the insurer will pay in total during the policy year. "
        "A higher limit protects you better from big hospital bills."
    )
    plans = ctx.get("plans") or []
    if plans:
        hi = max(plans, key=lambda p: p["coverage"])
        lo = min(plans, key=lambda p: p["coverage"])
        base += f" Plans here range from {lakh(lo['coverage'])} to {lakh(hi['coverage'])}, the highest being {hi['plan']}."
    return base, ["Which plan has the highest coverage?", "What is a deductible?"]


def a_waiting(ctx: dict) -> Reply:
    return (
        "A waiting period is the time after you buy a policy before certain treatments, often pre-existing conditions, become claimable. "
        "The catalogue here doesn't list waiting periods, so I can't tell you the exact length for a plan. It's in the policy document, so check it before you buy.",
        ["What is a pre-existing condition?", "Which plans cover pre-existing conditions?"],
    )


def a_network(ctx: dict) -> Reply:
    return (
        "Network hospitals are the hospitals that have an agreement with your insurer, which usually allows cashless treatment. "
        "Going outside the network can mean you pay first and claim later. I don't have hospital lists for the plans here, so ask the insurer for its current network list.",
        ["What is cashless treatment?", "How do I file a claim?"],
    )


def a_cashless(ctx: dict) -> Reply:
    return (
        "With cashless treatment, the insurer settles the bill directly with a network hospital, so you only pay the non-covered part. "
        "With reimbursement, you pay first, then file a claim with bills and receipts and get the money back. "
        "In InsureSync you can submit and track a reimbursement claim from Claims and Prior Auth.",
        ["How do I file a claim?", "What documents do I need for a claim?"],
    )


def a_exclusion(ctx: dict) -> Reply:
    return (
        "Exclusions are things a policy doesn't pay for. Common ones are cosmetic procedures, some pre-existing conditions during the waiting period, and treatments that aren't medically necessary. "
        "I don't have the exact exclusion list for each plan, so please read the policy wording. I'd rather tell you that than guess.",
        ["What is a pre-existing condition?", "What is prior authorization?"],
    )


def a_preexisting(ctx: dict) -> Reply:
    base = (
        "A pre-existing condition is a health problem you already have before buying the policy, like diabetes or high blood pressure. "
        "Some plans cover it, some only after a waiting period."
    )
    pe = [p for p in (ctx.get("plans") or []) if p["preexisting"]]
    if pe:
        base += f" In our catalogue, {len(pe)} plans cover it, including {', '.join(p['plan'] for p in pe[:4])}."
        prof = ctx.get("profile")
        if prof and (prof["family_history"] or max(prof["diabetes_risk"], prof["hypertension_risk"], prof["heart_disease_risk"]) >= 0.6):
            base += " Given your profile, that is worth prioritising."
    return base, ["Which plans cover pre-existing conditions?", "What is a waiting period?"]


def a_renewal(ctx: dict) -> Reply:
    return (
        "Policies usually need renewing every year. Pay on time to avoid a lapse, since most insurers give a short grace period, and a lapse can reset waiting periods. "
        "Many plans also reward claim-free years with a no-claim bonus. Those terms aren't stored in this app, so confirm them with your insurer.",
        ["What is a waiting period?", "Which plan is best for me?"],
    )


def a_policy(ctx: dict) -> Reply:
    return (
        "Health insurance is an agreement: you pay a monthly premium, and the insurer pays for covered medical costs up to a limit after you meet your deductible. "
        "InsureSync helps you choose the right plan with a transparent score, then manage claims and prior authorizations in one place.",
        ["What is a deductible?", "How is my score calculated?", "Which plan is best for me?"],
    )


def a_tier(ctx: dict) -> Reply:
    return (
        "Plans come in three tiers. Basic plans have low premiums but lower cover and higher deductibles. Standard plans balance cost and cover. "
        "Premium plans cost more, but give high coverage, low deductibles, richer benefits and faster claims.",
        ["Compare the top plans", "Which is the cheapest plan?"],
    )


def a_approval(ctx: dict) -> Reply:
    plans = ctx.get("plans") or []
    base = "Claim approval rate is the share of claims an insurer historically approves. Combined with settlement speed, it forms the Claim Reliability Score."
    if plans:
        best = max(plans, key=lambda p: p["approval_rate"])
        base += f" The highest in the catalogue is {best['plan']} at {best['approval_rate']*100:.0f} percent, settling in about {best['claim_days']} days."
    return base, ["Which plan is most reliable for claims?", "How is my score calculated?"]


# ---- claims -----------------------------------------------------------------

def a_claim_howto(ctx: dict) -> Reply:
    return (
        "To file a claim, open Claims and Prior Auth from the sidebar, describe what the claim is for, enter the amount, and submit. "
        "It goes through submitted, under review, then approved or rejected, and finally paid. You get a live notification at each step. "
        "Keep your bills, receipts and discharge summary ready in case the reviewer asks.",
        ["What documents do I need for a claim?", "How long does a claim take?", "What's my claim status?"],
    )


def a_claim_flow(ctx: dict) -> Reply:
    return (
        "A claim moves through these stages. Submitted means we received it. Under review means a reviewer is checking it. "
        "Then it's Approved or Rejected. Approved claims move to Paid once the money is released. A rejected claim stays rejected, but the reviewer's notes explain why.",
        ["How long does a claim take?", "What if my claim is rejected?"],
    )


def a_claim_docs(ctx: dict) -> Reply:
    return (
        "Usually you'll need the hospital or clinic bills and receipts, the doctor's prescription or discharge summary, test and diagnostic reports, and your policy details. "
        "Write a clear description when you submit, since reviewers read it first. Exact requirements can vary by insurer.",
        ["How do I file a claim?", "How long does a claim take?"],
    )


def a_claim_time(ctx: dict) -> Reply:
    plans = ctx.get("plans") or []
    base = "It depends on the insurer."
    if plans:
        fast = min(plans, key=lambda p: p["claim_days"])
        slow = max(plans, key=lambda p: p["claim_days"])
        base = (
            f"It depends on the insurer. In our catalogue, average settlement ranges from about {fast['claim_days']} days with {fast['plan']} "
            f"to {slow['claim_days']} days with {slow['plan']}."
        )
    return base + " Clear documents usually speed things up.", ["How do I file a claim?", "What's my claim status?"]


def a_claim_status(ctx: dict) -> Reply:
    if ctx.get("role") != "customer":
        return a_provider_queue(ctx)
    claims = ctx.get("claims") or []
    if not claims:
        return (
            "You haven't filed any claims yet. When you do, you can track them under Claims and Prior Auth.",
            ["How do I file a claim?", "What documents do I need for a claim?"],
        )
    c = claims[0]
    text = f"Your latest claim, number {c['id']} for {inr(c['amount'])} ({c['description'][:60]}), is {status_words(c['status'])}."
    text += {
        "submitted": " It's waiting for a reviewer to pick it up.",
        "under_review": " A reviewer is checking it now. You'll get a notification when it changes.",
        "approved": " Great news, the next step is payment.",
        "paid": " It has been paid out.",
        "rejected": " Check the reviewer's notes for the reason.",
    }.get(c["status"], "")
    if c["notes"]:
        text += f" Reviewer note: {c['notes']}"
    if len(claims) > 1:
        counts: dict[str, int] = {}
        for x in claims:
            counts[x["status"]] = counts.get(x["status"], 0) + 1
        text += " Across all your claims: " + ", ".join(f"{n} {status_words(s)}" for s, n in counts.items()) + "."
    return text, ["What if my claim is rejected?", "How long does a claim take?", "What's my prior authorization status?"]


def a_claim_rejected(ctx: dict) -> Reply:
    rej = [c for c in (ctx.get("claims") or []) if c["status"] == "rejected"]
    pre = ""
    if rej:
        c = rej[0]
        pre = f"Your claim number {c['id']} was rejected." + (f" The reviewer wrote: {c['notes']}." if c["notes"] else " No reviewer note was left.") + " "
    return (
        pre
        + "A rejection usually comes from missing documents, a service that isn't covered, a waiting period, or no prior authorization. "
        "Read the reviewer's notes, gather what's missing, and ask your insurer about an appeal or review. In this app a rejected claim can't be reopened, so you may need to submit a fresh claim with the right documents.",
        ["What documents do I need for a claim?", "What is prior authorization?"],
    )


# ---- prior auth -------------------------------------------------------------

def a_pa_what(ctx: dict) -> Reply:
    return (
        "Prior authorization is your insurer's approval, given before certain procedures such as surgeries or expensive scans, "
        "confirming they're medically necessary and will be covered. Without it, a claim can be rejected. "
        "Submit the procedure and your medical justification under Claims and Prior Auth.",
        ["How do I request prior authorization?", "What do urgency levels mean?", "What's my prior authorization status?"],
    )


def a_pa_howto(ctx: dict) -> Reply:
    return (
        "Open Claims and Prior Auth, choose the prior authorization form, enter the procedure name, and write the medical justification, ideally what your doctor recommended and why. "
        "Choose the urgency, then submit. You'll be notified as it's reviewed.",
        ["What do urgency levels mean?", "What if my authorization is denied?"],
    )


def a_pa_urgency(ctx: dict) -> Reply:
    return (
        "Routine is for planned care with no time pressure. Urgent means it should be reviewed quickly because delay could affect your health. "
        "Emergency is for situations that can't wait. In a real emergency, get treated first and submit after.",
        ["How do I request prior authorization?", "What's my prior authorization status?"],
    )


def a_pa_status(ctx: dict) -> Reply:
    if ctx.get("role") != "customer":
        return a_provider_queue(ctx)
    pas = ctx.get("prior_auths") or []
    if not pas:
        return (
            "You haven't submitted any prior authorizations yet. You can do that under Claims and Prior Auth.",
            ["How do I request prior authorization?", "What is prior authorization?"],
        )
    a = pas[0]
    text = f"Your latest prior authorization, for {a['procedure']}, is {status_words(a['status'])}. Urgency: {a['urgency']}."
    text += {
        "pending": " It's waiting for review.",
        "approved": " It's approved, so you can go ahead with the procedure as planned.",
        "denied": " It was denied. Check the reviewer's notes.",
        "more_info_needed": " The reviewer needs more information. Send extra medical details and resubmit.",
    }.get(a["status"], "")
    if a["notes"]:
        text += f" Reviewer note: {a['notes']}"
    if len(pas) > 1:
        text += f" You have {len(pas)} requests in total."
    return text, ["What if my authorization is denied?", "What's my claim status?"]


def a_pa_denied(ctx: dict) -> Reply:
    return (
        "If a prior authorization is denied, read the reviewer's notes for the reason. Often your doctor can add stronger medical justification, "
        "test results or an alternative treatment, and you can submit a new request. If the status says more info needed, they're asking for exactly that.",
        ["How do I request prior authorization?", "What's my prior authorization status?"],
    )


# ---- score & plans ----------------------------------------------------------

def a_irs_explain(ctx: dict) -> Reply:
    base = (
        "The Insurance Recommendation Score, from 0 to 100, blends four things. "
        "Coverage Fit, or CPF, counts for 35 percent: how well the plan's limit and deductible suit your health risk. "
        "Benefits Match, or BMS, is 25 percent: how many of your preferred benefits the plan includes. "
        "Claim Reliability, or CRS, is 25 percent: the insurer's approval rate and speed. "
        "Then Premium Cost, or PMC, is subtracted at 15 percent, as a penalty for how much the premium strains your budget. Higher is better."
    )
    p = top_plan(ctx)
    if p:
        base += f" Your top plan, {p['plan']}, scores {p['irs']:.1f}."
    return base, ["Why is my top plan ranked first?", "How can I improve my score?", "What is CPF?"]


def a_irs_component(ctx: dict, which: str) -> Reply:
    texts = {
        "cpf": "Coverage Fit Score, or CPF, rates how well a plan's coverage limit and deductible suit you. Higher limits and lower deductibles score better, and they matter more when your predicted health risk is higher. It carries 35 percent of the total.",
        "bms": "Benefits Match Score, or BMS, is the share of your preferred benefits that a plan includes. If you picked dental and mental health, a plan offering both scores 100. It carries 25 percent.",
        "crs": "Claim Reliability Score, or CRS, combines the insurer's historical approval rate, at 70 percent, with how fast it settles claims, at 30 percent. It carries 25 percent of the total.",
        "pmc": "Premium Cost Factor, or PMC, is a penalty. The more of your monthly budget the premium takes, the bigger it gets, and plans costing more than your budget are penalised heavily. It's subtracted at 15 percent.",
    }
    text = texts[which]
    p = top_plan(ctx)
    if p:
        text += f" For {p['plan']} yours is {p[which]:.0f}."
    return text, ["How is my score calculated?", "How can I improve my score?"]


def a_irs_improve(ctx: dict) -> Reply:
    prof = ctx.get("profile")
    text = (
        "The score measures how well a plan fits you, so you improve it with better inputs. "
        "Upload recent, complete documents, since coverage fit depends on the health values in your report. "
        "Mention the benefits you care about, such as dental or mental health, in your health report or habits log, because benefit matching only counts what it finds there. "
        "And remember the premium penalty depends on your monthly budget, which comes from your bank statement."
    )
    if prof and not prof["preferred_benefits"]:
        text += " Right now no preferred benefits were detected, so benefit matching uses a neutral score."
    return text, ["How is my score calculated?", "Which plan is best for me?"]


def a_my_scores(ctx: dict) -> Reply:
    p = top_plan(ctx)
    if not p:
        return _need_profile()
    return (
        f"Your best match is {p['plan']} with a score of {p['irs']:.1f} out of 100. Coverage fit is {p['cpf']:.0f}, benefits match {p['bms']:.0f}, "
        f"claim reliability {p['crs']:.0f}, and the premium penalty is {p['pmc']:.0f}.",
        ["Why is it ranked first?", "Compare the top plans"],
    )


def a_best_plan(ctx: dict) -> Reply:
    if ctx.get("role") != "customer":
        return a_irs_explain(ctx)
    p = top_plan(ctx)
    if not p:
        return _need_profile()
    prof = ctx["profile"]
    text = (
        f"Based on your profile, {p['plan']} by {p['provider']} is your best match, with a score of {p['irs']:.1f}. "
        f"It costs {inr(p['premium'])} a month against your {inr(prof['monthly_budget'])} budget, covers up to {lakh(p['coverage'])}, "
        f"has a {inr(p['deductible'])} deductible, and includes {benefits_text(p['benefits'])}. "
        f"The insurer approves about {p['approval_rate']*100:.0f} percent of claims, in around {p['claim_days']} days."
    )
    if p["premium"] > prof["monthly_budget"]:
        fit = next((x for x in ctx["plans"] if x["premium"] <= prof["monthly_budget"]), None)
        text += " Heads up: that is above your budget."
        if fit:
            text += f" The best plan within your budget is {fit['plan']} at {inr(fit['premium'])}, scoring {fit['irs']:.1f}."
    elif len(ctx["plans"]) > 1:
        n = ctx["plans"][1]
        text += f" Runner-up: {n['plan']} at {n['irs']:.1f}."
    return text, ["Why is it ranked first?", "Compare the top plans", "Show me plans within my budget"]


def a_why_plan(ctx: dict, plan: dict | None = None) -> Reply:
    p = plan or top_plan(ctx)
    if not p or "irs" not in p or not ctx.get("profile"):
        return _need_profile()
    prof = ctx["profile"]
    parts = {"coverage fit": p["cpf"], "benefits match": p["bms"], "claim reliability": p["crs"]}
    best = max(parts, key=parts.get)
    ratio = p["premium"] / prof["monthly_budget"] if prof["monthly_budget"] else 0
    text = (
        f"{p['plan']} scores {p['irs']:.1f}. Its strongest area is {best} at {parts[best]:.0f}. "
        f"Coverage fit is {p['cpf']:.0f}, benefits match {p['bms']:.0f} and claim reliability {p['crs']:.0f}. "
    )
    if ratio <= 1:
        text += f"The premium uses {ratio*100:.0f} percent of your budget, so the penalty is {p['pmc']:.0f}."
    else:
        text += f"The premium is {ratio:.1f} times your budget, so the penalty is a heavy {p['pmc']:.0f}."
    rank = ctx["plans"].index(p) + 1 if p in ctx["plans"] else None
    if rank and rank > 1:
        text += f" It ranks number {rank}."
    return text, ["Compare the top plans", "How can I improve my score?"]


def a_compare(ctx: dict, text: str = "") -> Reply:
    plans = ctx.get("plans") or []
    if not plans:
        return "I don't see any plans in the catalogue yet.", []
    squashed = re.sub(r"[^a-z0-9]", "", text.lower())
    named = [p for p in plans if re.sub(r"[^a-z0-9]", "", p["plan"].lower()) in squashed]
    chosen = named[:3] if len(named) >= 2 else plans[:3]
    out = "Here is the comparison. "
    for i, p in enumerate(chosen, 1):
        score = f", score {p['irs']:.1f}" if "irs" in p else ""
        out += f"{i}. {plan_line(p)}{score}, {p['approval_rate']*100:.0f} percent claim approval. "
    cheapest = min(chosen, key=lambda p: p["premium"])
    biggest = max(chosen, key=lambda p: p["coverage"])
    out += f"{cheapest['plan']} is the cheapest, and {biggest['plan']} gives the most cover."
    return out.strip(), ["Which plan is best for me?", "Which is the cheapest plan?"]


def a_cheapest(ctx: dict) -> Reply:
    plans = ctx.get("plans") or []
    if not plans:
        return "I don't see any plans yet.", []
    p = min(plans, key=lambda x: x["premium"])
    return (
        f"The lowest premium is {p['plan']} by {p['provider']} at {inr(p['premium'])} a month, with {lakh(p['coverage'])} cover and a {inr(p['deductible'])} deductible. "
        "The catch: cheap plans usually have higher deductibles, fewer benefits and slower claims, so cheapest isn't always best value.",
        ["Show me plans within my budget", "Which plan is best for me?"],
    )


def a_highest_cover(ctx: dict) -> Reply:
    plans = ctx.get("plans") or []
    if not plans:
        return "I don't see any plans yet.", []
    p = max(plans, key=lambda x: x["coverage"])
    return (
        f"The highest coverage is {p['plan']} by {p['provider']}: {lakh(p['coverage'])} cover, {inr(p['deductible'])} deductible, at {inr(p['premium'])} a month, "
        f"including {benefits_text(p['benefits'])}.",
        ["Show me plans within my budget", "Which plan is best for me?"],
    )


def a_within_budget(ctx: dict) -> Reply:
    prof = ctx.get("profile")
    plans = ctx.get("plans") or []
    if not prof:
        return _need_profile()
    ok = [p for p in plans if p["premium"] <= prof["monthly_budget"]]
    if not ok:
        cheapest = min(plans, key=lambda p: p["premium"])
        return (
            f"No plan fits within your {inr(prof['monthly_budget'])} monthly budget right now. The cheapest is {cheapest['plan']} at {inr(cheapest['premium'])}. "
            "Your budget is estimated from your bank statement, so if it has changed, re-analyze with an updated statement.",
            ["Which is the cheapest plan?"],
        )
    ok.sort(key=lambda p: p.get("irs", 0), reverse=True)
    names = "; ".join(f"{p['plan']} at {inr(p['premium'])}" for p in ok[:4])
    return (
        f"With a budget of {inr(prof['monthly_budget'])} a month, {len(ok)} plan{'s fit' if len(ok) > 1 else ' fits'}. The best scoring ones are: {names}.",
        ["Which plan is best for me?", "Compare the top plans"],
    )


def a_benefit_search(ctx: dict, text: str) -> Reply:
    t = text.lower()
    key = next((k for k in ["dental", "maternity", "mental", "wellness", "teleconsult", "pre-existing", "preexisting", "pre existing"] if k in t), None)
    if not key:
        return a_compare(ctx)
    plans = ctx.get("plans") or []
    if key.startswith("pre"):
        hits = [p for p in plans if p["preexisting"]]
        label = "pre-existing conditions"
    else:
        tag = "mental_health" if key == "mental" else key
        hits = [p for p in plans if tag in p["benefits"]]
        label = BENEFIT_LABELS.get(tag, tag)
    if not hits:
        return f"None of the plans in the catalogue include {label}.", ["Compare the top plans"]
    hits.sort(key=lambda p: p.get("irs", p["coverage"]), reverse=True)
    lst = "; ".join(f"{p['plan']} at {inr(p['premium'])}" for p in hits[:5])
    return f"{len(hits)} plans include {label}: {lst}.", ["Which plan is best for me?", "Compare the top plans"]


def a_plan_detail(ctx: dict, p: dict) -> Reply:
    extra = " and covers pre-existing conditions" if p["preexisting"] and "pre-existing" not in p["benefits"] else ""
    text = (
        f"{p['plan']} by {p['provider']} is a {p['tier']} plan. It costs {inr(p['premium'])} a month, covers up to {lakh(p['coverage'])}, "
        f"with a {inr(p['deductible'])} deductible. It includes {benefits_text(p['benefits'])}{extra}. "
        f"Claims are approved about {p['approval_rate']*100:.0f} percent of the time, in around {p['claim_days']} days."
    )
    if "irs" in p:
        text += f" Your score for it is {p['irs']:.1f}."
    return text, ["Why is it scored that way?", "Compare the top plans", "Which plan is best for me?"]


def a_claim_reliable(ctx: dict) -> Reply:
    plans = ctx.get("plans") or []
    if not plans:
        return "I don't see any plans yet.", []
    best = max(plans, key=lambda p: p["approval_rate"] * 0.7 + (30 - min(p["claim_days"], 30)) / 30 * 0.3)
    fast = min(plans, key=lambda p: p["claim_days"])
    return (
        f"For reliable claims, {best['plan']} stands out with a {best['approval_rate']*100:.0f} percent approval rate and about {best['claim_days']} days to settle. "
        f"The fastest settling is {fast['plan']} at {fast['claim_days']} days.",
        ["Which plan is best for me?", "What is claim approval rate?"],
    )


# ---- health -----------------------------------------------------------------

def a_my_risk(ctx: dict) -> Reply:
    prof = ctx.get("profile")
    if not prof:
        return _need_profile()
    d, h, c = prof["diabetes_risk"], prof["hypertension_risk"], prof["heart_disease_risk"]
    text = (
        f"Your estimated risks are: diabetes {d*100:.0f} percent, which is {risk_band(d)}; "
        f"hypertension {h*100:.0f} percent, {risk_band(h)}; and heart disease {c*100:.0f} percent, {risk_band(c)}. "
    )
    worst = max([("diabetes", d), ("hypertension", h), ("heart disease", c)], key=lambda x: x[1])
    if worst[1] >= 0.6:
        text += f"{worst[0].capitalize()} is the one to watch, so plans with stronger coverage and lower deductibles are favoured for you. "
    else:
        text += "Nothing is in the high range, so you have more freedom to optimise for price. "
    text += "These are statistical estimates from your profile, not a diagnosis. A doctor can tell you what they mean for you."
    return text, ["How are risks predicted?", "Which plan is best for me?", "How do I update my profile?"]


def a_risk_how(ctx: dict) -> Reply:
    return (
        "We use machine learning models to estimate your chance of diabetes, hypertension and heart disease from your age, BMI, "
        "blood pressure, glucose, smoking status and family history. The average risk then shapes the Coverage Fit part of your plan score, steering higher-risk profiles toward stronger coverage. "
        "They're estimates to guide plan choice, not a medical diagnosis.",
        ["Explain my risk levels", "How is my score calculated?"],
    )


def a_bmi(ctx: dict) -> Reply:
    prof = ctx.get("profile")
    base = "BMI is your weight in kilograms divided by your height in metres squared. Generally, 18.5 to 24.9 is considered healthy, 25 to 29.9 is overweight, and 30 or more is obese, though lower cut-offs are often used for Asian populations."
    if prof:
        v = prof["bmi"]
        band = "underweight" if v < 18.5 else "in the healthy range" if v < 25 else "in the overweight range" if v < 30 else "in the obese range"
        base += f" Yours is {v:.1f}, which is {band}."
    return base + " For personal advice, check with your doctor.", ["Explain my risk levels", "How do I update my profile?"]


def a_bp(ctx: dict) -> Reply:
    prof = ctx.get("profile")
    base = "Systolic blood pressure is the top number in a reading. Under 120 is normal, 120 to 129 is elevated, and 130 or more is considered high, which is called hypertension."
    if prof:
        v = prof["systolic_bp"]
        band = "in the normal range" if v < 120 else "slightly elevated" if v < 130 else "in the high range"
        base += f" Yours is recorded as {v}, which is {band}."
    return base + " Only a doctor can diagnose this, and a single reading isn't enough.", ["Explain my risk levels", "How are risks predicted?"]


def a_glucose(ctx: dict) -> Reply:
    prof = ctx.get("profile")
    base = "For fasting blood glucose, under 100 mg/dL is normal, 100 to 125 suggests prediabetes, and 126 or more on repeated tests points to diabetes."
    if prof:
        v = prof["glucose_level"]
        band = "in the normal range" if v < 100 else "in the prediabetes range" if v < 126 else "in the diabetic range"
        base += f" Your recorded level is {v:g}, which is {band}, assuming it was a fasting reading."
    return base + " This is general information. Please see a doctor for testing and advice.", ["Explain my risk levels", "Which plans cover pre-existing conditions?"]


def a_smoker(ctx: dict) -> Reply:
    prof = ctx.get("profile")
    base = "Smoking raises the risk of heart disease and high blood pressure, and the models treat it as a risk factor."
    if prof:
        base += " Your profile says you " + ("smoke" if prof["smoker"] else "don't smoke") + "."
    return base + " Quitting is one of the most effective ways to lower these risks.", ["Explain my risk levels", "How do I update my profile?"]


def a_profile_howto(ctx: dict) -> Reply:
    return (
        "Open Health Profile from the sidebar and upload three documents: a bank expenditure statement as PDF, CSV or Excel, a health report as PDF or image, "
        "and a habits and lifestyle log. Then tap Analyze my documents. To update later, choose Re-analyze with new documents, and your risks and plan rankings refresh.",
        ["How are my documents used?", "Explain my risk levels"],
    )


def a_docs_used(ctx: dict) -> Reply:
    return (
        "Your bank statement gives your monthly insurance budget. We use an explicit insurance budget line if there is one, otherwise about 10 percent of your monthly income, "
        "and 2,500 rupees if neither is found. Your health report supplies age, BMI, blood pressure, glucose and family history, and smoking can come from the report or the habits log. "
        "Preferred benefits are picked up from keywords in the report and log. If a value can't be found, a typical default is used, so complete documents give more accurate results.",
        ["Explain my risk levels", "How do I update my profile?"],
    )


def a_my_profile(ctx: dict) -> Reply:
    prof = ctx.get("profile")
    if not prof:
        return _need_profile()
    pref = benefits_text(prof["preferred_benefits"]) if prof["preferred_benefits"] else "none selected"
    return (
        f"Your profile shows age {prof['age']}, BMI {prof['bmi']:.1f}, systolic pressure {prof['systolic_bp']}, glucose {prof['glucose_level']:g}, "
        f"{'a smoker' if prof['smoker'] else 'a non-smoker'}, {'with' if prof['family_history'] else 'no'} family history, "
        f"a monthly budget of {inr(prof['monthly_budget'])}, and preferred benefits: {pref}.",
        ["Explain my risk levels", "Which plan is best for me?", "How do I update my profile?"],
    )


# ---- app / misc -------------------------------------------------------------

def a_navigate(ctx: dict) -> Reply:
    role = ctx.get("role")
    if role == "customer":
        t = (
            "Everything is in the left sidebar. Overview shows your summary, Health Profile is where you enter your details, Recommendations ranks plans, "
            "Claims and Prior Auth is where you submit and track requests, and AI Advisor is me."
        )
    elif role == "provider":
        t = "Your Review Queue is the first item in the sidebar. That's where you review claims and prior authorizations. AI Advisor is me."
    else:
        t = "Analytics is the first item in the sidebar. AI Advisor is me."
    return t, ["How do I file a claim?", "How do I update my profile?"]


def a_notifications(ctx: dict) -> Reply:
    return (
        "Tap the bell at the top right. You get a live notification whenever a claim or prior authorization is submitted or its status changes, with no refresh needed.",
        ["What's my claim status?"],
    )


def a_privacy(ctx: dict) -> Reply:
    return (
        "Your account is protected with a login, passwords are stored hashed rather than as plain text, and access is role-based, so customers only see their own data, while providers and admins see what their job needs. "
        "Your health details are used only to estimate risk and rank plans. For anything beyond this, check your organisation's privacy policy.",
        ["How are risks predicted?"],
    )


def a_provider_queue(ctx: dict) -> Reply:
    if ctx.get("role") == "customer":
        return (
            "Providers review claims and prior authorizations, and you'll be notified live when anything changes.",
            ["What's my claim status?", "What's my prior authorization status?"],
        )
    q = ctx.get("queue", {})
    return (
        f"There are {q.get('pending_claims', 0)} claims awaiting action and {q.get('pending_prior_auths', 0)} prior authorizations pending. "
        "Claims move submitted, under review, then approved or rejected, and approved claims can be marked paid. A claim can't skip stages. "
        "Prior authorizations can be set to approved, denied, or more info needed, and you can add a note that the customer will see.",
        ["What are the claim stages?", "What is prior authorization?"],
    )


def a_admin_analytics(ctx: dict) -> Reply:
    if ctx.get("role") == "admin":
        return (
            "The Analytics page summarises platform activity, including claims, prior authorizations and recommendation trends. I can explain any term you see there.",
            ["What are the claim stages?", "How is the score calculated?"],
        )
    return a_navigate(ctx)


def a_medical(ctx: dict) -> Reply:
    return (
        "I'm not able to give medical advice, diagnose conditions or suggest medicines. Please talk to a doctor for that. "
        "What I can do is check whether a plan covers a treatment type, or explain how to request prior authorization for a procedure.",
        ["What is prior authorization?", "Which plans cover pre-existing conditions?"],
    )


def a_contact(ctx: dict) -> Reply:
    return (
        "I can't connect you to a person from here, and I don't have insurer phone numbers. Your policy document and your insurer's website list their support lines. "
        "For emergencies, call 112.",
        ["How do I file a claim?"],
    )


def a_fallback(ctx: dict) -> Reply:
    chips = (
        ["Which plan is best for me?", "What's my claim status?", "Explain my risk levels", "What is a deductible?"]
        if ctx.get("role") == "customer"
        else ["What are the claim stages?", "How is the score calculated?", "What is prior authorization?"]
    )
    return (
        "I'm not sure I understood that. I'm best with insurance terms like deductible, premium and coverage, your plan recommendations and score, claims, prior authorizations, and your health risk levels. "
        "Could you rephrase, or pick one of these?",
        chips,
    )


# --------------------------------------------------------------------------- #
# Router
# --------------------------------------------------------------------------- #

SIMPLE = {
    "greeting": a_greeting, "about_bot": a_about, "voice_help": a_voice_help, "thanks": a_thanks, "bye": a_bye, "smalltalk": a_smalltalk,
    "emergency": a_emergency, "self_harm": a_self_harm,
    "g_deductible": a_deductible, "g_premium": a_premium, "g_copay": a_copay, "g_oop": a_oop, "g_limit": a_limit,
    "g_waiting": a_waiting, "g_network": a_network, "g_cashless": a_cashless, "g_exclusion": a_exclusion,
    "g_preexisting": a_preexisting, "g_renewal": a_renewal, "g_policy": a_policy, "g_tier": a_tier, "g_approval": a_approval,
    "claim_howto": a_claim_howto, "claim_flow": a_claim_flow, "claim_docs": a_claim_docs, "claim_time": a_claim_time,
    "claim_status": a_claim_status, "claim_rejected": a_claim_rejected,
    "pa_what": a_pa_what, "pa_howto": a_pa_howto, "pa_urgency": a_pa_urgency, "pa_status": a_pa_status, "pa_denied": a_pa_denied,
    "irs_explain": a_irs_explain, "irs_improve": a_irs_improve, "my_scores": a_my_scores, "best_plan": a_best_plan,
    "why_plan": a_why_plan, "cheapest": a_cheapest, "highest_cover": a_highest_cover, "within_budget": a_within_budget,
    "claim_reliable": a_claim_reliable, "my_risk": a_my_risk, "risk_how": a_risk_how, "g_bmi": a_bmi, "g_bp": a_bp,
    "g_glucose": a_glucose, "g_smoker": a_smoker, "profile_howto": a_profile_howto, "docs_used": a_docs_used, "my_profile": a_my_profile,
    "navigate": a_navigate, "notifications": a_notifications, "privacy": a_privacy, "provider_queue": a_provider_queue,
    "admin_analytics": a_admin_analytics, "medical_advice": a_medical, "contact": a_contact,
}

# When intents tie, prefer the more specific one.
PREFER = [
    "self_harm", "emergency", "claim_rejected", "pa_denied", "pa_status", "pa_howto", "claim_time", "claim_status", "my_risk",
    "docs_used", "why_plan", "irs_improve", "my_scores", "within_budget", "benefit_search", "highest_cover", "cheapest", "claim_reliable", "irs_cpf", "irs_bms", "irs_crs", "irs_pmc",
]


def _last_user_intent(history: list[dict], current: str) -> str | None:
    for turn in reversed(history):
        if turn.get("role") == "user" and turn.get("content", "").strip() != current.strip():
            found = detect_intents(turn["content"])
            if found:
                return found[0][0]
    return None


def rule_based_reply(message: str, ctx: dict, history: list[dict]) -> Reply:
    text = message.strip()
    plans = ctx.get("plans") or []
    intents = detect_intents(text)
    # "hello, tell me about X" is a question, not just a greeting
    if len(text.split()) > 3:
        intents = [(i, s) for i, s in intents if i not in ("greeting", "thanks", "bye")] or intents
    names = [i for i, _ in intents]

    for safety in ("self_harm", "emergency"):
        if safety in names:
            return SIMPLE[safety](ctx)

    # a plan was named explicitly
    named_plan = find_plan(text, plans)
    if named_plan and "compare_plans" not in names:
        if "why_plan" in names:
            return a_why_plan(ctx, named_plan)
        generic = {"plan_detail", "best_plan", "g_premium", "g_limit", "g_deductible", "g_tier"}
        if set(names) <= generic or len(text.split()) <= 4:
            return a_plan_detail(ctx, named_plan)
    if "compare_plans" in names:
        return a_compare(ctx, text)

    if not intents or set(names) <= {"plan_detail"}:
        prov = find_provider(text, plans)
        if prov:
            owned = [p for p in plans if p["provider"] == prov]
            return f"{prov} offers: " + "; ".join(plan_line(p) for p in owned) + ".", ["Compare the top plans", "Which plan is best for me?"]
        if intents:  # only "tell me about ..." with no known plan or insurer
            return a_compare(ctx, text)
        if FOLLOWUP_RE.match(text.lower()):
            last = _last_user_intent(history, text)
            if last in ("best_plan", "my_scores", "irs_explain"):
                return a_why_plan(ctx)
            if last in SIMPLE:
                return SIMPLE[last](ctx)
        return a_fallback(ctx)

    top_score = intents[0][1]
    contenders = [i for i, s in intents if s >= top_score - 1]
    intent = next((p for p in PREFER if p in contenders), contenders[0])

    if intent in ("irs_cpf", "irs_bms", "irs_crs", "irs_pmc"):
        return a_irs_component(ctx, intent.split("_")[1])
    if intent == "benefit_search":
        return a_benefit_search(ctx, text)
    if intent == "plan_detail":
        return a_compare(ctx, text)
    if intent in SIMPLE:
        return SIMPLE[intent](ctx)
    return a_fallback(ctx)


# --------------------------------------------------------------------------- #
# Public entry point
# --------------------------------------------------------------------------- #

def get_advisor_reply(message: str, context: dict | None = None, history: list[dict] | None = None) -> tuple[str, str, list[str]]:
    """Returns (reply, source, suggestions); source is 'llm' or 'rule_based'."""
    ctx = context or {}
    history = history or []

    # Safety topics are always answered by the deterministic engine, never left to chance.
    names = [i for i, _ in detect_intents(message)]
    if "self_harm" in names or "emergency" in names:
        reply, chips = rule_based_reply(message, ctx, history)
        return reply, "rule_based", chips

    if settings.openai_api_key:
        try:
            reply = _llm_reply(message, ctx, history)
            _, chips = rule_based_reply(message, ctx, history)
            return reply, "llm", chips
        except Exception:
            pass  # fall through to the knowledge engine on any API/network error

    reply, chips = rule_based_reply(message, ctx, history)
    return reply, "rule_based", chips
