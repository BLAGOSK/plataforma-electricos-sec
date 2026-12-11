# Respaldos de PostgreSQL: pg_dump diario con retención y copia opcional a un bucket S3.
FROM postgres:16-alpine
RUN apk add --no-cache aws-cli tzdata
COPY respaldar.sh restaurar.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/respaldar.sh /usr/local/bin/restaurar.sh
ENTRYPOINT ["/usr/local/bin/respaldar.sh"]
CMD ["programado"]
