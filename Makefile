.PHONY: update dev check test build merge-to-prod

BFF_PORT ?= 3100
BFF_TARGET ?= http://127.0.0.1:$(BFF_PORT)
FRONT_HOST ?= 0.0.0.0
FRONT_PORT ?= 4200

update:
	git pull --ff-only
	docker compose up -d --build

dev:
	BFF_PORT="$(BFF_PORT)" BFF_TARGET="$(BFF_TARGET)" FRONT_HOST="$(FRONT_HOST)" FRONT_PORT="$(FRONT_PORT)" npm run dev

check:
	NODE_OPTIONS=--disable-warning=ExperimentalWarning npm run check

test:
	NODE_OPTIONS=--disable-warning=ExperimentalWarning npm test

build:
	npm run build

merge-to-prod:
	git fetch origin dev prod
	git merge-base --is-ancestor origin/prod origin/dev
	git push origin refs/remotes/origin/dev:refs/heads/prod
