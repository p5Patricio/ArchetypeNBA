"""add clv_line_adjusted_pct to simulated_bet

Line-adjusted CLV uses a Gaussian margin translation (sigma=14.14) to estimate
the equivalent closing price at the bet's line when the market moved. Only
computed for Pinnacle spreads/totals; NULL otherwise. See settlement.fill_clv().

Revision ID: e2a5c9d3f7b1
Revises: c7e9a1b3d5f8
Create Date: 2026-11-12
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e2a5c9d3f7b1"
down_revision: Union[str, None] = "c7e9a1b3d5f8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "simulated_bet",
        sa.Column("clv_line_adjusted_pct", sa.Numeric(precision=7, scale=5), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("simulated_bet", "clv_line_adjusted_pct")
