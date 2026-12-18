FROM maven:3.9.11-eclipse-temurin-25 AS build

WORKDIR /workspace

COPY pom.xml .
COPY event-contracts/pom.xml event-contracts/pom.xml
COPY services/api-service/pom.xml services/api-service/pom.xml
COPY services/worker-service/pom.xml services/worker-service/pom.xml

RUN mvn -B -pl services/worker-service -am dependency:go-offline

COPY event-contracts/src event-contracts/src
COPY services/worker-service/src services/worker-service/src

RUN mvn -B -pl services/worker-service -am -DskipTests package

FROM eclipse-temurin:25-jre-alpine

RUN addgroup -S clearcents && adduser -S clearcents -G clearcents

WORKDIR /app

COPY --from=build --chown=clearcents:clearcents \
    /workspace/services/worker-service/target/worker-service-*.jar app.jar

USER clearcents

ENTRYPOINT ["java", "-jar", "/app/app.jar"]