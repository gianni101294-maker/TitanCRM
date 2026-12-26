from backend.app.schemas.opportunity import OpportunityResponse
from pydantic import BaseModel


class PipelineResponse(BaseModel):
    prospect: list[OpportunityResponse]
    contacted: list[OpportunityResponse]
    proposal: list[OpportunityResponse]
    negotiation: list[OpportunityResponse]
    won: list[OpportunityResponse]
    lost: list[OpportunityResponse]