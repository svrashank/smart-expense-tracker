"""Rename category id and make names unique ignoring case

Revision ID: 3f4399a52f4e
Revises: 401f7d5b2034
Create Date: 2026-12-21 13:19:48.922850

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '3f4399a52f4e'
down_revision: Union[str, Sequence[str], None] = '401f7d5b2034'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.alter_column("categories", "category_id", new_column_name="id")
    op.drop_constraint(op.f('uq_categories_user_id_name'), 'categories', type_='unique')
    op.create_index('uq_categories_user_id_lower_name', 'categories', ['user_id', sa.literal_column('lower(name)')], unique=True)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index('uq_categories_user_id_lower_name', table_name='categories')
    op.create_unique_constraint(op.f('uq_categories_user_id_name'), 'categories', ['user_id', 'name'])
    op.alter_column("categories", "id", new_column_name="category_id")
    

