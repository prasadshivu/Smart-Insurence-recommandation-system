from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database import get_db
from app.models.claim import Claim
from app.models.health_profile import HealthProfile
from app.models.policy import Policy
from app.models.prior_auth import PriorAuthorization
from app.models.user import User
from app.schemas.advisor import AdvisorMessageIn, AdvisorMessageOut
from app.services.irs_engine import rank_policies
from app.services.llm_advisor import get_advisor_reply

router = APIRouter(prefix="/api/advisor", tags=["advisor"])


def _plan_dict(p: Policy, r=None) -> dict:
    d = {
        "plan": p.plan_name,
        "provider": p.provider_name,
        "premium": p.monthly_premium,
        "coverage": p.coverage_limit,
        "deductible": p.deductible,
        "approval_rate": p.claim_approval_rate,
        "claim_days": p.avg_claim_days,
        "benefits": [b.strip() for b in (p.benefits or "").split(",") if b.strip()],
        "preexisting": bool(p.covers_preexisting),
        "tier": p.tier,
    }
    if r is not None:
        d.update(irs=r.irs_score, cpf=r.cpf, bms=r.bms, crs=r.crs, pmc=r.pmc)
    return d


def build_context(user: User, db: Session) -> dict:
    """Everything the advisor is allowed to know about this user, as plain data."""
    ctx: dict = {"role": user.role, "name": user.full_name, "profile": None, "claims": [], "prior_auths": [], "plans": []}

    policies = db.query(Policy).all()
    profile = db.query(HealthProfile).filter(HealthProfile.user_id == user.id).first()

    if user.role == "customer":
        if profile:
            ctx["profile"] = {
                "age": profile.age,
                "bmi": profile.bmi,
                "systolic_bp": profile.systolic_bp,
                "glucose_level": profile.glucose_level,
                "smoker": bool(profile.smoker),
                "family_history": bool(profile.family_history),
                "monthly_budget": profile.monthly_budget,
                "preferred_benefits": [b.strip() for b in (profile.preferred_benefits or "").split(",") if b.strip()],
                "diabetes_risk": profile.diabetes_risk,
                "hypertension_risk": profile.hypertension_risk,
                "heart_disease_risk": profile.heart_disease_risk,
            }
            ctx["plans"] = [_plan_dict(p, r) for p, r in rank_policies(profile, policies)]
        else:
            ctx["plans"] = [_plan_dict(p) for p in policies]

        claims = db.query(Claim).filter(Claim.user_id == user.id).order_by(Claim.created_at.desc()).limit(10).all()
        ctx["claims"] = [
            {"id": c.id, "description": c.description, "amount": c.amount_claimed, "status": c.status, "notes": c.reviewer_notes or ""}
            for c in claims
        ]
        pas = (
            db.query(PriorAuthorization)
            .filter(PriorAuthorization.user_id == user.id)
            .order_by(PriorAuthorization.created_at.desc())
            .limit(10)
            .all()
        )
        ctx["prior_auths"] = [
            {"id": a.id, "procedure": a.procedure, "urgency": a.urgency, "status": a.status, "notes": a.reviewer_notes or ""}
            for a in pas
        ]
    else:
        ctx["plans"] = [_plan_dict(p) for p in policies]
        pending_claims = db.query(Claim).filter(Claim.status.in_(["submitted", "under_review"])).count()
        pending_pa = db.query(PriorAuthorization).filter(PriorAuthorization.status.in_(["pending", "more_info_needed"])).count()
        ctx["queue"] = {"pending_claims": pending_claims, "pending_prior_auths": pending_pa}

    return ctx


@router.post("/chat", response_model=AdvisorMessageOut)
def chat(payload: AdvisorMessageIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ctx = build_context(user, db)
    history = [t.model_dump() for t in payload.history[-8:]]
    reply, source, suggestions = get_advisor_reply(payload.message, ctx, history)
    return AdvisorMessageOut(reply=reply, source=source, suggestions=suggestions)
