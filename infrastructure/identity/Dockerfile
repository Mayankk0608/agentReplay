FROM quay.io/keycloak/keycloak:26.8.2

RUN /opt/keycloak/bin/kc.sh build --db=postgres
COPY --chown=1000:0 agentreplay-realm.json /opt/keycloak/data/import/agentreplay-realm.json

EXPOSE 8080
CMD ["start", "--optimized", "--import-realm"]
