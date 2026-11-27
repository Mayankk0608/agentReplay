FROM postgres:17.12-alpine

RUN --mount=type=bind,target=/source \
    --mount=type=secret,id=build_ca \
    if [ -f /run/secrets/build_ca ]; then export SSL_CERT_FILE=/run/secrets/build_ca; fi \
    && apk add --no-cache --upgrade libxml2 su-exec \
    && grep -q 'exec gosu postgres' /usr/local/bin/docker-entrypoint.sh \
    && sed -i 's/exec gosu postgres/exec su-exec postgres/' /usr/local/bin/docker-entrypoint.sh \
    && rm /usr/local/bin/gosu \
    && cp /source/10-roles.sql /docker-entrypoint-initdb.d/10-roles.sql \
    && chmod 644 /docker-entrypoint-initdb.d/10-roles.sql
