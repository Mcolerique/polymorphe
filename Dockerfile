# Image de production de Polymorphe : l'API sert aussi le front compilé.
#
# Construite depuis la racine du dépôt :
#   docker build -t polymorphe .
# Le conteneur écoute sur le port 3000 et attend DATABASE_URL (PostgreSQL).

FROM node:26-bookworm-slim

# Même version de pnpm que le champ `packageManager` du package.json.
RUN npm install --global pnpm@12.21.0

WORKDIR /app

# Les manifestes d'abord : tant qu'ils ne changent pas, Docker réutilise la
# couche des dépendances et la construction suivante est bien plus rapide.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
COPY packages/content/package.json packages/content/
COPY packages/systems/dnd5e/package.json packages/systems/dnd5e/
COPY packages/systems/cpr/package.json packages/systems/cpr/
COPY packages/systems/avatar/package.json packages/systems/avatar/
RUN pnpm install --frozen-lockfile

# Puis le code, et la compilation du front et de l'API.
COPY . .
RUN pnpm --filter @polymorphe/web build && pnpm --filter @polymorphe/api build

ENV NODE_ENV=production \
    PORT=3000 \
    STATIC_DIR=/app/apps/web/dist

# Pas besoin des droits root pour servir l'application.
USER node
EXPOSE 3000

# Sonde de santé, utilisée par `docker compose ps` et les redémarrages.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/api/dist/index.js"]
