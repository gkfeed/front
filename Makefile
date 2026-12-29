.PHONY: update dev update-dev check test build merge-to-prod

FRONT_HOST ?= 0.0.0.0
FRONT_PORT ?= 4200

update:
	git pull --ff-only
	docker compose up -d --build

dev:
	mkdir -p data
	DEV_UID="$$(id -u)" DEV_GID="$$(id -g)" FRONT_HOST="$(FRONT_HOST)" FRONT_PORT="$(FRONT_PORT)" \
		docker compose -f docker-compose.dev.yaml up -d --build --wait

update-dev:
	git pull --ff-only origin dev
	$(MAKE) dev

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
