package admin

import (
	"api/models"
	"api/utils"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type userUpd struct {
	Name     string  `json:"name"`
	Role     string  `json:"role"`
	Region   string  `json:"region"`
	Age      *uint8  `json:"age"`
	Gender   string  `json:"gender"`
	Caption  *string `json:"caption"`
	Verified *bool   `json:"verified"`
	Notify   *bool   `json:"notify"`
}

func GetUsers(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.User{})

	if s := ctx.Query("search"); s != "" {
		q = q.Where("name ILIKE ? OR email ILIKE ?", "%"+s+"%", "%"+s+"%")
	}
	if role := ctx.Query("role"); role != "" {
		q = q.Where("role = ?", role)
	}

	var users []models.User
	res, err := paginate(ctx, q, &users)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	for i := range users {
		users[i].Gender = utils.DenormalizeGender(users[i].Gender)
	}

	ctx.JSON(http.StatusOK, gin.H{"users": users, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func GetUser(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	user.Gender = utils.DenormalizeGender(user.Gender)

	ctx.JSON(http.StatusOK, gin.H{"user": user})
}

func UpdateUser(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	var in userUpd
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// map[string]any is used here because values are mixed types (string, uint8)
	// as required by GORM's Updates method.
	upd := map[string]any{}
	if in.Name != "" {
		upd["name"] = in.Name
	}
	if in.Role != "" {
		upd["role"] = in.Role
	}
	if in.Region != "" {
		upd["region"] = in.Region
	}
	if in.Age != nil {
		upd["age"] = *in.Age
	}
	if in.Gender != "" {
		upd["gender"] = utils.NormalizeGender(in.Gender)
	}
	if in.Caption != nil {
		upd["caption"] = *in.Caption
	}
	if in.Verified != nil {
		upd["verified"] = *in.Verified
	}
	if in.Notify != nil {
		upd["notify"] = *in.Notify
	}

	if len(upd) > 0 {
		if err := db.Model(&user).Updates(upd).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update user"})
			return
		}
	}

	db.First(&user, uid)
	user.Gender = utils.DenormalizeGender(user.Gender)
	ctx.JSON(http.StatusOK, gin.H{"user": user})
}

func DeleteUser(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	if user.Role == "admin" {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "cannot delete admin account"})
		return
	}

	if err := db.Delete(&user).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete user"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "user deleted"})
}
