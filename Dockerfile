FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY routemate-java/backend/pom.xml .
RUN mvn -q dependency:go-offline
COPY routemate-java/backend/src ./src
RUN mvn -DskipTests package

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
ENV PORT=10000
EXPOSE 10000
ENTRYPOINT ["sh", "-c", "java -Xmx350m -Dserver.address=0.0.0.0 -Dserver.port=${PORT} -jar app.jar"]
