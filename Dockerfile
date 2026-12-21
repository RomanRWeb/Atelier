# Visual regression environment: OS, fonts and Chromium are pinned together,
# so screenshots are identical on every machine and in CI.
FROM mcr.microsoft.com/playwright:v1.65.2-noble

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

CMD ["npx", "playwright", "test"]
