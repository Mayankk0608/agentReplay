FROM axllent/mailpit:v1.34.0 AS mail
FROM caddy:2.11.9-alpine AS proxy
FROM quay.io/keycloak/keycloak:26.8.2

ENV KC_CACHE=local
RUN /opt/keycloak/bin/kc.sh build --db=postgres

ENV JAVA_OPTS_KC_HEAP="-Xms48m -Xmx192m" \
    JAVA_OPTS_APPEND="-XX:ActiveProcessorCount=1 -XX:-UseG1GC -XX:+UseSerialGC -XX:MaxMetaspaceSize=176m -XX:ReservedCodeCacheSize=48m -XX:MaxDirectMemorySize=24m" \
    XDG_DATA_HOME=/tmp/caddy-data \
    XDG_CONFIG_HOME=/tmp/caddy-config
COPY --chown=1000:0 infrastructure/identity/agentreplay-realm.json /opt/keycloak/data/import/agentreplay-realm.json
COPY --from=mail /mailpit /mailpit
COPY --from=proxy /usr/bin/caddy /opt/keycloak/bin/caddy
COPY infrastructure/mailpit/start.sh /opt/keycloak/bin/start-mailpit
COPY infrastructure/identity/Caddyfile infrastructure/identity/start-render.sh /opt/keycloak/conf/

EXPOSE 10000
ENTRYPOINT ["/bin/bash", "/opt/keycloak/conf/start-render.sh"]
