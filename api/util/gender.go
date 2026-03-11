package util

func NormalizeGender(g string) string {
	switch g {
	case "male", "men":
		return "men"
	case "female", "women":
		return "women"
	case "other", "unisex":
		return "unisex"
	default:
		return ""
	}
}

func DenormalizeGender(g string) string {
	switch g {
	case "men":
		return "male"
	case "women":
		return "female"
	case "unisex":
		return "other"
	default:
		return g
	}
}
