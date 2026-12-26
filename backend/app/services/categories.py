"""Category rules: defaults for new users, and (next) the CRUD rules."""

from app.models.transactions import NecessityLevel as N
from app.models.transactions import TransactionType as T

# Every new user gets these. Order matters: ids follow it, and the frontend gives
# expense categories their colours in id order.
DEFAULT_CATEGORIES: list[dict] = [
    {"name": "Food & Dining", "transaction_type": T.EXPENSE, "necessity_index": N.MEDIUM},
    {"name": "Groceries", "transaction_type": T.EXPENSE, "necessity_index": N.HIGH},
    {"name": "Transport", "transaction_type": T.EXPENSE, "necessity_index": N.MEDIUM},
    {"name": "Shopping", "transaction_type": T.EXPENSE, "necessity_index": N.LOW},
    {"name": "Bills & Utilities", "transaction_type": T.EXPENSE, "necessity_index": N.HIGH},
    {"name": "Rent", "transaction_type": T.EXPENSE, "necessity_index": N.HIGH},
    {"name": "Entertainment", "transaction_type": T.EXPENSE, "necessity_index": N.LOW},
    {"name": "Health & Fitness", "transaction_type": T.EXPENSE, "necessity_index": N.HIGH},
    {"name": "Fees & Charges", "transaction_type": T.EXPENSE, "necessity_index": N.MEDIUM},
    {"name": "Salary", "transaction_type": T.INCOME, "necessity_index": None},
    {"name": "Freelance", "transaction_type": T.INCOME, "necessity_index": None},
    {"name": "Interest", "transaction_type": T.INCOME, "necessity_index": None},
]
