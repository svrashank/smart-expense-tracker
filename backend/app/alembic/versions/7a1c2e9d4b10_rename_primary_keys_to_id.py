"""Rename transactions, budgets and goals primary keys to id

Revision ID: 7a1c2e9d4b10
Revises: 3f4399a52f4e
Create Date: 2026-12-23 12:00:00

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "7a1c2e9d4b10"
down_revision: Union[str, Sequence[str], None] = "3f4399a52f4e"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

RENAMES = [
    ("transactions", "transaction_id"),
    ("budgets", "budget_id"),
    ("goals", "goal_id"),
]


def upgrade() -> None:
    """Rename in place, so rows, sequences and primary keys are kept."""
    for table, old in RENAMES:
        op.alter_column(table, old, new_column_name="id")


def downgrade() -> None:
    for table, old in reversed(RENAMES):
        op.alter_column(table, "id", new_column_name=old)
