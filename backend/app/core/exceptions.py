"""Domain errors raised by services. They say *what* went wrong, not which HTTP
status it maps to; that mapping lives in app/api/errors.py."""


class AppError(Exception):
    code = "APP_ERROR"
    message = "Something went wrong."

    def __init__(self, message: str | None = None) -> None:
        self.message = message or self.message
        super().__init__(self.message)


class NotAuthenticated(AppError):
    code = "NOT_AUTHENTICATED"
    message = "Not authenticated."


class InvalidCredentials(AppError):
    code = "INVALID_CREDENTIALS"
    message = "Invalid email or password."


class IncorrectPassword(AppError):
    code = "INCORRECT_PASSWORD"
    message = "Incorrect password."


class UserAlreadyExists(AppError):
    code = "USER_EXISTS"
    message = "User already exists. Please login."


class TooManyAttempts(AppError):
    """Login is throttled. `retry_after` is the seconds left until the blocking
    counter expires; the API sends it as the Retry-After header, and the
    message stays fixed so it never reveals which counter tripped."""

    code = "TOO_MANY_ATTEMPTS"
    message = "Too many login attempts. Please try again later."

    def __init__(self, *, retry_after: int) -> None:
        self.retry_after = retry_after
        # Runs AppError.__init__, which sets self.message and Exception.args (str(error)).
        super().__init__()
