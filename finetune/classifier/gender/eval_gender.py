import json

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

ALLOWED_GENDERS = {"male", "female", "unisex", "kids"}

INPUT_FILE = "../vectors.jsonl"
MODEL_IN = "gender_model.joblib"
ENCODER_IN = "gender_label_encoder.joblib"


def main():
    print("Loading vectors...")
    X, y = [], []

    with open(INPUT_FILE) as f:
        for line in f:
            line = line.strip()
            if not line:
                continue

            rec = json.loads(line)
            payload = rec.get("payload") or {}
            gender = payload.get("gender")
            vector = rec.get("vector")

            if not gender or gender not in ALLOWED_GENDERS:
                continue

            img_vec = vector.get("img") if isinstance(vector, dict) else None
            txt_vec = vector.get("txt") if isinstance(vector, dict) else None
            if not img_vec or not txt_vec:
                continue

            X.append(img_vec + txt_vec)
            y.append(gender)

    X = np.array(X, dtype=np.float32)

    try:
        le = joblib.load(ENCODER_IN)
        clf = joblib.load(MODEL_IN)
    except FileNotFoundError:
        print(f"Error: Could not find {MODEL_IN} or {ENCODER_IN}. Did you train yet?")
        return

    y_enc = le.transform(y)

    # Mirror the exact split from train_gender.py to evaluate only the held-out set
    _, X_test, _, y_test = train_test_split(
        X, y_enc, test_size=0.15, stratify=y_enc, random_state=42
    )

    y_pred = clf.predict(X_test)

    print(f"\nAccuracy: {accuracy_score(y_test, y_pred):.4f}\n")

    print("Classification Report:")
    print(classification_report(y_test, y_pred, target_names=le.classes_))

    print("Confusion Matrix (rows=actual, cols=predicted):")
    cm = confusion_matrix(y_test, y_pred)
    df_cm = pd.DataFrame(cm, index=le.classes_, columns=le.classes_)
    print(df_cm.to_string())


if __name__ == "__main__":
    main()
