.PHONY: install run mcp test eval eval-full docker fmt golden-sheet golden-apply
install:
	python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt -r requirements-dev.txt
run:
	uvicorn backend.app:app --reload
mcp:
	python -m backend.mcp_server
test:
	pytest -q
eval:
	python -m backend.eval.runner
eval-full:
	python -m backend.eval.runner --full
docker:
	docker build -t groundedrag -f infra/Dockerfile .
golden-sheet:
	python -m backend.eval.review sheet
golden-apply:
	python -m backend.eval.review apply
