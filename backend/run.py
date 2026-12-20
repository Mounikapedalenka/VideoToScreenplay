import uvicorn

from app.config.settings import settings


if __name__ == "__main__":

    uvicorn.run(
        "app.main:application",
        host=settings.HOST,
        port=settings.PORT,
        reload=False
    )