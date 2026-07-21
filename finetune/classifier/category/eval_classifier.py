import json

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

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
MODEL_IN = "category_model.joblib"
ENCODER_IN = "label_encoder.joblib"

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

    try:
        le = joblib.load(ENCODER_IN)
        clf = joblib.load(MODEL_IN)
    except FileNotFoundError:
        print(f"Error: Could not find {MODEL_IN} or {ENCODER_IN}. Did you retrain yet?")
        return

    y_enc = le.transform(y)

    # Use the exact same split and random state as train_classifier.py
    # to evaluate exclusively on the test set
    _, X_test, _, y_test = train_test_split(
        X, y_enc, test_size=0.15, stratify=y_enc, random_state=42
    )

    y_pred = clf.predict(X_test)

    print(f"\nAccuracy: {accuracy_score(y_test, y_pred):.4f}\n")
    
    print("Classification Report:")
    print(classification_report(y_test, y_pred, target_names=le.classes_))

    print("Confusion Matrix (rows=actual, cols=predicted):")
    cm = confusion_matrix(y_test, y_pred)
    
    # Format beautifully with pandas
    df_cm = pd.DataFrame(cm, index=le.classes_, columns=le.classes_)
    print(df_cm.to_string())

if __name__ == "__main__":
    main()
