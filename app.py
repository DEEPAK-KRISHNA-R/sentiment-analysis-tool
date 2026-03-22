import os
import sys
import json
import base64
import io
import re
import string
from datetime import datetime
from collections import Counter

from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS

# ── NLP imports ──────────────────────────────────────────────────────────────
import nltk
from nltk.sentiment.vader import SentimentIntensityAnalyzer
from nltk.tokenize import word_tokenize, sent_tokenize
from nltk.corpus import stopwords
from textblob import TextBlob
from wordcloud import WordCloud
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.colors as mcolors

# ── Download NLTK data (runs once) ───────────────────────────────────────────
NLTK_PACKAGES = ["vader_lexicon", "punkt", "stopwords", "averaged_perceptron_tagger", "punkt_tab"]
for pkg in NLTK_PACKAGES:
    try:
        nltk.data.find(f"tokenizers/{pkg}")
    except LookupError:
        try:
            nltk.data.find(f"sentiment/{pkg}")
        except LookupError:
            try:
                nltk.data.find(f"corpora/{pkg}")
            except LookupError:
                nltk.download(pkg, quiet=True)

# Ensure all downloads
for pkg in NLTK_PACKAGES:
    nltk.download(pkg, quiet=True)

# ── Flask App ─────────────────────────────────────────────────────────────────
app = Flask(__name__, static_folder="static", static_url_path="")
CORS(app)

vader = SentimentIntensityAnalyzer()

# ── Helpers ───────────────────────────────────────────────────────────────────

POSITIVE_EMOJIS = {"😊", "😄", "😃", "❤️", "👍", "✨", "🎉", "💯", "🔥", "😍", "🥰", "💪", "🌟", "🤩"}
NEGATIVE_EMOJIS = {"😢", "😭", "😡", "👎", "💔", "😤", "😠", "🤮", "😖", "😞", "😨"}

POSITIVE_SLANG = {"lit", "goat", "💀", "no cap", "slay", "banger", "bussin", "w", "based"}
NEGATIVE_SLANG = {"trash", "mid", "cringe", "l", "cap", "sus", "clapped", "yikes"}

ASPECT_KEYWORDS = {
    "quality":     ["quality", "build", "material", "solid", "durable", "sturdy", "flimsy", "cheap"],
    "performance": ["fast", "slow", "speed", "performance", "efficient", "lag", "smooth", "quick"],
    "price":       ["price", "cost", "expensive", "cheap", "affordable", "value", "worth", "deal"],
    "service":     ["service", "support", "staff", "customer", "helpful", "rude", "friendly", "response"],
    "design":      ["design", "look", "style", "beautiful", "ugly", "aesthetic", "appearance", "attractive"],
    "usability":   ["easy", "hard", "difficult", "intuitive", "confusing", "simple", "complex", "user-friendly"],
}

EMOTION_KEYWORDS = {
    "joy":       ["happy", "joy", "delighted", "excited", "thrilled", "fantastic", "wonderful", "great", "love", "amazing"],
    "anger":     ["angry", "furious", "rage", "hate", "terrible", "awful", "horrible", "disgust", "mad"],
    "sadness":   ["sad", "depressed", "unhappy", "disappoint", "frustrated", "upset", "miserable", "cry"],
    "fear":      ["scared", "afraid", "worried", "anxious", "frightened", "nervous", "terrified", "panic"],
    "surprise":  ["surprised", "shocked", "unexpected", "unbelievable", "wow", "unreal", "astonished"],
    "trust":     ["trust", "reliable", "confident", "believe", "honest", "genuine", "legit", "authentic"],
    "anticipation": ["hope", "expect", "await", "looking forward", "excited about", "can't wait"],
    "disgust":   ["disgusting", "gross", "nasty", "revolting", "repulsive", "horrible", "awful", "terrible"],
}


def clean_text(text: str) -> str:
    """Minimal clean – keep emojis for VADER."""
    text = re.sub(r"http\S+|www\S+|https\S+", "", text)
    text = re.sub(r"@\w+", "", text)
    text = re.sub(r"#(\w+)", r"\1", text)
    return text.strip()


def get_label(compound: float) -> str:
    if compound >= 0.05:
        return "positive"
    if compound <= -0.05:
        return "negative"
    return "neutral"


def detect_emotions(text: str) -> dict[str, float]:
    lower = text.lower()
    scores = {}
    for emotion, words in EMOTION_KEYWORDS.items():
        count = sum(1 for w in words if w in lower)
        scores[emotion] = min(count / max(len(words) * 0.3, 1), 1.0)
    total = sum(scores.values()) or 1
    return {k: round(v / total, 3) for k, v in scores.items()}


def detect_aspects(text: str) -> dict[str, str]:
    lower = text.lower()
    results = {}
    for aspect, keywords in ASPECT_KEYWORDS.items():
        found_words = [w for w in keywords if w in lower]
        if found_words:
            # Check sentiment around those words
            scores = [vader.polarity_scores(sent)["compound"]
                      for sent in sent_tokenize(text)
                      if any(w in sent.lower() for w in found_words)]
            avg = sum(scores) / len(scores) if scores else 0
            results[aspect] = get_label(avg)
    return results


def extract_keywords(text: str, top_n: int = 10) -> list[dict]:
    try:
        stop_words = set(stopwords.words("english"))
    except Exception:
        stop_words = set()
    tokens = word_tokenize(text.lower())
    filtered = [t for t in tokens if t.isalpha() and t not in stop_words and len(t) > 2]
    freq = Counter(filtered)
    keywords = []
    for word, count in freq.most_common(top_n):
        score = vader.polarity_scores(word)["compound"]
        keywords.append({"word": word, "count": count, "sentiment": get_label(score), "score": round(score, 3)})
    return keywords


def sentence_breakdown(text: str) -> list[dict]:
    sentences = sent_tokenize(text)
    breakdown = []
    for sent in sentences:
        vs = vader.polarity_scores(sent)
        tb = TextBlob(sent)
        breakdown.append({
            "sentence": sent,
            "vader_compound": round(vs["compound"], 3),
            "textblob_polarity": round(tb.sentiment.polarity, 3),
            "label": get_label(vs["compound"]),
            "subjectivity": round(tb.sentiment.subjectivity, 3),
        })
    return breakdown


def generate_wordcloud_base64(text: str, sentiment: str) -> str:
    try:
        stop_words = set(stopwords.words("english"))
    except Exception:
        stop_words = set()

    color_map = {
        "positive": ["#00d4aa", "#00b894", "#55efc4", "#00cec9"],
        "negative": ["#fd79a8", "#e84393", "#d63031", "#ff7675"],
        "neutral":  ["#a29bfe", "#6c5ce7", "#74b9ff", "#0984e3"],
    }
    colors = color_map.get(sentiment, color_map["neutral"])

    def color_func(*args, **kwargs):
        import random
        return random.choice(colors)

    try:
        wc = WordCloud(
            width=800, height=400,
            background_color="#0f0f1a",
            color_func=color_func,
            stopwords=stop_words,
            max_words=50,
            prefer_horizontal=0.8,
        ).generate(text)

        buf = io.BytesIO()
        plt.figure(figsize=(10, 5), facecolor="#0f0f1a")
        plt.imshow(wc, interpolation="bilinear")
        plt.axis("off")
        plt.tight_layout(pad=0)
        plt.savefig(buf, format="png", bbox_inches="tight", facecolor="#0f0f1a")
        plt.close()
        buf.seek(0)
        return base64.b64encode(buf.read()).decode("utf-8")
    except Exception as e:
        print(f"WordCloud error: {e}")
        return ""


def ensemble_sentiment(text: str) -> dict:
    """Combine VADER + TextBlob for a robust ensemble score."""
    vs = vader.polarity_scores(text)
    tb = TextBlob(text)

    vader_compound = vs["compound"]
    tb_polarity    = tb.sentiment.polarity

    # Weighted average (VADER is better for social media)
    ensemble_compound = round(0.65 * vader_compound + 0.35 * tb_polarity, 4)
    label = get_label(ensemble_compound)

    # Confidence: distance from thresholds, normalised
    confidence = round(min(abs(ensemble_compound) / 0.6, 1.0) * 100, 1)

    return {
        "label":            label,
        "compound":         ensemble_compound,
        "confidence":       confidence,
        "vader": {
            "compound":  round(vader_compound, 4),
            "positive":  round(vs["pos"], 4),
            "negative":  round(vs["neg"], 4),
            "neutral":   round(vs["neu"], 4),
            "label":     get_label(vader_compound),
        },
        "textblob": {
            "polarity":      round(tb_polarity, 4),
            "subjectivity":  round(tb.sentiment.subjectivity, 4),
            "label":         get_label(tb_polarity),
        },
    }


# ── Routes ────────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return send_from_directory("static", "index.html")


@app.route("/api/analyze", methods=["POST"])
def analyze():
    data = request.get_json(force=True)
    text = (data.get("text") or "").strip()

    if not text:
        return jsonify({"error": "No text provided"}), 400
    if len(text) > 10000:
        return jsonify({"error": "Text exceeds 10 000 character limit"}), 400

    cleaned = clean_text(text)

    sentiment    = ensemble_sentiment(cleaned)
    emotions     = detect_emotions(cleaned)
    aspects      = detect_aspects(cleaned)
    keywords     = extract_keywords(cleaned)
    sentences    = sentence_breakdown(cleaned)
    wordcloud_b64 = generate_wordcloud_base64(cleaned, sentiment["label"])

    # Basic stats
    word_count = len(cleaned.split())
    char_count = len(cleaned)
    avg_word_len = round(sum(len(w) for w in cleaned.split()) / max(word_count, 1), 1)

    return jsonify({
        "sentiment":    sentiment,
        "emotions":     emotions,
        "aspects":      aspects,
        "keywords":     keywords,
        "sentences":    sentences,
        "wordcloud":    wordcloud_b64,
        "stats": {
            "word_count":    word_count,
            "char_count":    char_count,
            "sentence_count": len(sentences),
            "avg_word_len":  avg_word_len,
        },
        "analyzed_at": datetime.utcnow().isoformat() + "Z",
    })


@app.route("/api/batch", methods=["POST"])
def batch_analyze():
    data  = request.get_json(force=True)
    texts = data.get("texts") or []

    if not texts:
        return jsonify({"error": "No texts provided"}), 400
    if len(texts) > 50:
        return jsonify({"error": "Batch limit is 50 texts"}), 400

    results = []
    for i, text in enumerate(texts):
        text = (text or "").strip()
        if not text:
            results.append({"index": i, "error": "Empty text"})
            continue
        cleaned = clean_text(text)
        s = ensemble_sentiment(cleaned)
        results.append({
            "index":     i,
            "text":      text[:120] + ("…" if len(text) > 120 else ""),
            "label":     s["label"],
            "compound":  s["compound"],
            "confidence": s["confidence"],
            "vader":     s["vader"],
            "textblob":  s["textblob"],
        })

    labels = [r.get("label") for r in results if "label" in r]
    summary = {
        "total":    len(results),
        "positive": labels.count("positive"),
        "negative": labels.count("negative"),
        "neutral":  labels.count("neutral"),
        "avg_compound": round(
            sum(r.get("compound", 0) for r in results if "compound" in r) / max(len(labels), 1), 4
        ),
    }

    return jsonify({"results": results, "summary": summary})


@app.route("/api/health")
def health():
    return jsonify({"status": "ok", "models": ["VADER", "TextBlob"]})


# ── Main ──────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    print("🚀  Sentiment Analysis Tool starting…")
    app.run(host="0.0.0.0", port=5000, debug=False)
