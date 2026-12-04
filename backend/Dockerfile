# ---- build ----
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props VitaDev.slnx ./
COPY src/VitaDev.Domain/VitaDev.Domain.csproj src/VitaDev.Domain/
COPY src/VitaDev.Api/VitaDev.Api.csproj src/VitaDev.Api/
RUN dotnet restore src/VitaDev.Api/VitaDev.Api.csproj
COPY src/ src/
RUN dotnet publish src/VitaDev.Api/VitaDev.Api.csproj -c Release -o /app --no-restore

# ---- runtime ----
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_ENVIRONMENT=Production \
    PORT=10000 \
    Database__Provider=Postgres
EXPOSE 10000
USER $APP_UID
ENTRYPOINT ["dotnet", "VitaDev.Api.dll"]
