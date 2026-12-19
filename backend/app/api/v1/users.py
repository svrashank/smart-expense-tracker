from fastapi import APIRouter, Response

from app.api.cookies import clear_auth_cookie
from app.api.deps import CurrentUser, SessionDep
from app.models import User
from app.schemas.users import UserDeactivate, UserDelete, UserOut, UserUpdate
from app.services import users as users_service

router = APIRouter()


@router.get("/me", response_model=UserOut)
async def read_me(current_user: CurrentUser) -> User:
    return current_user


@router.post("/me/delete")
async def delete_me(
    body: UserDelete, current_user: CurrentUser, db: SessionDep, response: Response
) -> dict[str, str]:
    await users_service.delete_account(db, current_user, body.password)
    clear_auth_cookie(response)
    return {"message": "Account deleted"}


@router.patch("/me", response_model=UserOut)
async def update_me(body: UserUpdate, current_user: CurrentUser, db: SessionDep) -> User:
    return await users_service.update_user(db, current_user, body)


@router.post("/me/deactivate", status_code=204)
async def deactivate_me(
    body: UserDeactivate, current_user: CurrentUser, response: Response, db: SessionDep
) -> None:
    await users_service.deactivate_account(db, current_user, body.password)
    clear_auth_cookie(response)
