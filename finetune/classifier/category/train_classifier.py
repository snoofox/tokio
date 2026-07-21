import json

import joblib
import numpy as np
from sklearn.callback import ProgressBar
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder

ALLOWED_CATEGORIES = {
    "Tops",
    "Bottoms",
    "Dresses",
    "Outerwear",
    "Footwear",
    "Bags",
    "Jewellery",
    "Headwear",
    "Activewear",
    "Ethnicwear",
    "Innerwear",
    "Accessories",
    "Sets",
    "Garbage",
}

INPUT_FILE = "vectors.jsonl"
MODEL_OUT = "category_model.joblib"
ENCODER_OUT = "label_encoder.joblib"

print("Loading vectors...")
X, y = [], []

with open(INPUT_FILE) as f:
    for line in f:
        line = line.strip()
        if not line:
            continue

        rec = json.loads(line)
        payload = rec.get("payload") or {}
        category = payload.get("category")
        status = payload.get("status")
        vector = rec.get("vector")

        if status == "Rejected":
            category = "Garbage"

        if not category or category not in ALLOWED_CATEGORIES:
            continue

        # Concatenate img + txt for stronger signal
        img_vec = vector.get("img") if isinstance(vector, dict) else None
        txt_vec = vector.get("txt") if isinstance(vector, dict) else None
        if not img_vec or not txt_vec:
            continue

        X.append(img_vec + txt_vec)
        y.append(category)

X = np.array(X, dtype=np.float32)
y = np.array(y)

print(f"Loaded {len(X)} samples across {len(set(y))} categories.")
for cat in sorted(set(y)):
    print(f"  {cat}: {(y == cat).sum()}")

le = LabelEncoder()
y_enc = le.fit_transform(y)

X_train, X_test, y_train, y_test = train_test_split(
    X, y_enc, test_size=0.15, stratify=y_enc, random_state=42
)

print(f"\nTraining on {len(X_train)}, testing on {len(X_test)}...")

weights = {"Activewear": 4, "Headwear": 3, "Jewellery": 2, "Sets": 4}
class_weight = {int(le.transform([k])[0]): v for k, v in weights.items()}

clf = LogisticRegression(
    max_iter=1000,
    solver="lbfgs",
    C=1.0,
    class_weight=class_weight,
)
clf.set_callbacks(ProgressBar())
clf.fit(X_train, y_train)

y_pred = clf.predict(X_test)
print("\nClassification Report:")
print(classification_report(y_test, y_pred, target_names=le.classes_))

joblib.dump(clf, MODEL_OUT)
joblib.dump(le, ENCODER_OUT)
print(f"\nModel saved to '{MODEL_OUT}', encoder saved to '{ENCODER_OUT}'.")
