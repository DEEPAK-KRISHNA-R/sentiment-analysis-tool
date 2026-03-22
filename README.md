# SentiAI — Sentiment Analysis Tool

A full-stack, NLP-powered sentiment analysis tool with a stunning dark-mode UI.

## Features

- **Ensemble NLP** — Combines VADER + TextBlob for robust sentiment scoring
- **Emotion Detection** — 8-dimensional emotion spectrum (joy, anger, sadness, fear, etc.)
- **Aspect-Based Sentiment** — Detects sentiment toward quality, price, performance, service, design & usability
- **Sentence-Level Breakdown** — Visualises the sentiment of every sentence
- **Keyword Extraction** — Highlights key terms with their individual sentiment
- **Word Cloud** — Visual representation of the most important words
- **Batch Analysis** — Analyse up to 50 texts at once with summary statistics
- **Analysis History** — Session-based history with one-click re-analysis

## Setup

```bash
pip install -r requirements.txt
python app.py
```

Then open **http://localhost:5000** in your browser.

## Keyboard Shortcut

- **Ctrl + Enter** (or **Cmd + Enter**) — Run analysis from any input tab

## Tech Stack

| Layer    | Technology                     |
|----------|--------------------------------|
| Backend  | Python + Flask                 |
| NLP      | VADER, TextBlob                |
| Visuals  | WordCloud, Matplotlib          |
| Frontend | HTML5, Vanilla CSS, JavaScript |
