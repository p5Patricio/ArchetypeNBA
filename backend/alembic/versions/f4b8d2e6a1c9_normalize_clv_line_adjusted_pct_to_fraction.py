"""normalize legacy clv_line_adjusted_pct percentages to decimal fractions

Previously ``settlement._maybe_fill_line_adjusted_clv`` multiplied the decimal
fraction by 100 before storing it in ``simulated_bet.clv_line_adjusted_pct``
(Numeric(7, 5)), whereas ``clv_pct`` and every downstream consumer expect a
decimal fraction (e.g. ``-0.04550`` for ``-4.55%``).

Every value present before this revision was written by the old code, so all
non-NULL rows are divided by 100 (a magnitude filter would miss legacy values
inside [-1%, +1%]; 23 such rows existed in production on 2026-12-22). Alembic
runs a revision once, and the lockstep deploy (AGENTS.md section 7) pauses the
tick and migrates before any new code writes fractions, so no fraction row can
exist yet. Do not re-run this SQL by hand.

Revision ID: f4b8d2e6a1c9
Revises: e2a5c9d3f7b1
Create Date: 2026-12-22
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f4b8d2e6a1c9"
down_revision: Union[str, None] = "e2a5c9d3f7b1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE simulated_bet "
            "SET clv_line_adjusted_pct = ROUND(clv_line_adjusted_pct / 100.0, 5) "
            "WHERE clv_line_adjusted_pct IS NOT NULL"
        )
    )


def downgrade() -> None:
    # Intentional no-op: once legacy percentage rows are converted to fractions,
    # they cannot be distinguished from rows originally recorded as fractions,
    # so multiplying back cannot safely target the same subset.
    pass
