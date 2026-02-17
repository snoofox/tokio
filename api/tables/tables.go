package tables

import (
	"github.com/GoAdminGroup/go-admin/context"
	"github.com/GoAdminGroup/go-admin/modules/db"
	"github.com/GoAdminGroup/go-admin/plugins/admin/modules/table"
	"github.com/GoAdminGroup/go-admin/template/types"
	"github.com/GoAdminGroup/go-admin/template/types/form"
)

func GetProductTable(ctx *context.Context) table.Table {
	productTable := table.NewDefaultTable(ctx, table.Config{
		Driver:     db.DriverPostgresql,
		CanAdd:     true,
		Editable:   true,
		Deletable:  true,
		Exportable: true,
		PrimaryKey: table.PrimaryKey{
			Type: db.Int,
			Name: table.DefaultPrimaryKeyName,
		},
	})

	info := productTable.GetInfo()
	info.AddField("ID", "id", db.Int).FieldSortable()
	info.AddField("Title", "title", db.Varchar).FieldFilterable(types.FilterType{Operator: types.FilterOperatorLike})
	info.AddField("Brand", "brand", db.Varchar).FieldFilterable(types.FilterType{Operator: types.FilterOperatorLike})
	info.AddField("Price", "price", db.Float)
	info.AddField("Currency", "currency", db.Varchar)
	info.AddField("Category", "category", db.Varchar).FieldFilterable(types.FilterType{Operator: types.FilterOperatorLike})
	info.AddField("Color", "color", db.Varchar).FieldFilterable(types.FilterType{Operator: types.FilterOperatorLike})
	info.AddField("Fabric", "fabric", db.Varchar).FieldFilterable(types.FilterType{Operator: types.FilterOperatorLike})
	info.AddField("Gender", "gender", db.Varchar).FieldFilterable(types.FilterType{Operator: types.FilterOperatorLike})
	info.AddField("Available", "available", db.Tinyint).FieldFilterable()
	info.AddField("Created At", "created_at", db.Timestamp).FieldSortable()

	info.SetTable("products").SetTitle("Products").SetDescription("Manage products")

	formList := productTable.GetForm()
	formList.AddField("ID", "id", db.Int, form.Default).FieldDisplayButCanNotEditWhenUpdate().FieldDisableWhenCreate()
	formList.AddField("URL", "url", db.Varchar, form.Text)
	formList.AddField("Title", "title", db.Varchar, form.Text)
	formList.AddField("Brand", "brand", db.Varchar, form.Text)
	formList.AddField("Price", "price", db.Float, form.Number)
	formList.AddField("Currency", "currency", db.Varchar, form.Text)
	formList.AddField("Category", "category", db.Varchar, form.Text)
	formList.AddField("Color", "color", db.Varchar, form.Text)
	formList.AddField("Fabric", "fabric", db.Varchar, form.Text)
	formList.AddField("Fit", "fit", db.Varchar, form.Text)
	formList.AddField("Gender", "gender", db.Varchar, form.Text)
	formList.AddField("Description", "desc", db.Text, form.TextArea)
	formList.AddField("Available", "available", db.Tinyint, form.Switch)
	formList.AddField("PHash", "phash", db.Varchar, form.Text)

	formList.SetTable("products").SetTitle("Products").SetDescription("Manage products")

	return productTable
}

func GetUserTable(ctx *context.Context) table.Table {
	userTable := table.NewDefaultTable(ctx, table.Config{
		Driver:     db.DriverPostgresql,
		CanAdd:     true,
		Editable:   true,
		Deletable:  true,
		Exportable: true,
		PrimaryKey: table.PrimaryKey{
			Type: db.Int,
			Name: table.DefaultPrimaryKeyName,
		},
	})

	info := userTable.GetInfo()
	info.AddField("ID", "id", db.Int).FieldSortable()
	info.AddField("Name", "name", db.Varchar).FieldFilterable(types.FilterType{Operator: types.FilterOperatorLike})
	info.AddField("Email", "email", db.Varchar).FieldFilterable(types.FilterType{Operator: types.FilterOperatorLike})
	info.AddField("Role", "role", db.Varchar).FieldFilterable()
	info.AddField("Region", "region", db.Varchar).FieldFilterable()
	info.AddField("Gender", "gender", db.Varchar).FieldFilterable()
	info.AddField("Age", "age", db.Int)
	info.AddField("Created At", "created_at", db.Timestamp).FieldSortable()

	info.SetTable("users").SetTitle("Users").SetDescription("Manage users")

	formList := userTable.GetForm()
	formList.AddField("ID", "id", db.Int, form.Default).FieldDisplayButCanNotEditWhenUpdate().FieldDisableWhenCreate()
	formList.AddField("Name", "name", db.Varchar, form.Text)
	formList.AddField("Email", "email", db.Varchar, form.Text)
	formList.AddField("Role", "role", db.Varchar, form.SelectSingle).
		FieldOptions(types.FieldOptions{
			{Text: "user", Value: "user"},
			{Text: "admin", Value: "admin"},
		}).FieldDefault("user")
	formList.AddField("Region", "region", db.Varchar, form.Text)
	formList.AddField("Gender", "gender", db.Varchar, form.Text)
	formList.AddField("Age", "age", db.Int, form.Number)

	formList.SetTable("users").SetTitle("Users").SetDescription("Manage users")

	return userTable
}

func GetCommentTable(ctx *context.Context) table.Table {
	commentTable := table.NewDefaultTable(ctx, table.Config{
		Driver:    db.DriverPostgresql,
		CanAdd:    true,
		Editable:  true,
		Deletable: true,
		PrimaryKey: table.PrimaryKey{
			Type: db.Int,
			Name: table.DefaultPrimaryKeyName,
		},
	})

	info := commentTable.GetInfo()
	info.AddField("ID", "id", db.Int).FieldSortable()
	info.AddField("User ID", "user_id", db.Int).FieldFilterable()
	info.AddField("Product ID", "product_id", db.Int).FieldFilterable()
	info.AddField("Text", "text", db.Text)
	info.AddField("Parent ID", "parent_id", db.Int)
	info.AddField("Created At", "created_at", db.Timestamp).FieldSortable()

	info.SetTable("comments").SetTitle("Comments").SetDescription("Manage comments")

	formList := commentTable.GetForm()
	formList.AddField("ID", "id", db.Int, form.Default).FieldDisplayButCanNotEditWhenUpdate().FieldDisableWhenCreate()
	formList.AddField("User ID", "user_id", db.Int, form.Number)
	formList.AddField("Product ID", "product_id", db.Int, form.Number)
	formList.AddField("Text", "text", db.Text, form.TextArea)
	formList.AddField("Parent ID", "parent_id", db.Int, form.Number)

	formList.SetTable("comments").SetTitle("Comments").SetDescription("Manage comments")

	return commentTable
}

func GetFeatureTable(ctx *context.Context) table.Table {
	featureTable := table.NewDefaultTable(ctx, table.Config{
		Driver:    db.DriverPostgresql,
		CanAdd:    true,
		Editable:  true,
		Deletable: true,
		PrimaryKey: table.PrimaryKey{
			Type: db.Int,
			Name: table.DefaultPrimaryKeyName,
		},
	})

	info := featureTable.GetInfo()
	info.AddField("ID", "id", db.Int).FieldSortable()
	info.AddField("Key", "key", db.Varchar).FieldFilterable()
	info.AddField("Name", "name", db.Varchar).FieldFilterable()
	info.AddField("Reset Interval", "reset_interval", db.Varchar).FieldFilterable()
	info.AddField("Active", "active", db.Tinyint).FieldFilterable()
	info.AddField("Created At", "created_at", db.Timestamp).FieldSortable()

	info.SetTable("features").SetTitle("Features").SetDescription("Manage features")

	formList := featureTable.GetForm()
	formList.AddField("ID", "id", db.Int, form.Default).FieldDisplayButCanNotEditWhenUpdate().FieldDisableWhenCreate()
	formList.AddField("Key", "key", db.Varchar, form.Text)
	formList.AddField("Name", "name", db.Varchar, form.Text)
	formList.AddField("Description", "description", db.Text, form.TextArea)
	formList.AddField("Reset Interval", "reset_interval", db.Varchar, form.SelectSingle).
		FieldOptions(types.FieldOptions{
			{Text: "daily", Value: "daily"},
			{Text: "weekly", Value: "weekly"},
			{Text: "monthly", Value: "monthly"},
		}).FieldDefault("daily")
	formList.AddField("Active", "active", db.Tinyint, form.Switch)

	formList.SetTable("features").SetTitle("Features").SetDescription("Manage features")

	return featureTable
}

func GetSubscriptionPlanTable(ctx *context.Context) table.Table {
	planTable := table.NewDefaultTable(ctx, table.Config{
		Driver:    db.DriverPostgresql,
		CanAdd:    true,
		Editable:  true,
		Deletable: true,
		PrimaryKey: table.PrimaryKey{
			Type: db.Int,
			Name: table.DefaultPrimaryKeyName,
		},
	})

	info := planTable.GetInfo()
	info.AddField("ID", "id", db.Int).FieldSortable()
	info.AddField("Name", "name", db.Varchar).FieldFilterable()
	info.AddField("Price", "price", db.Float)
	info.AddField("Currency", "currency", db.Varchar)
	info.AddField("Interval", "interval", db.Varchar).FieldFilterable()
	info.AddField("Is Default", "is_default", db.Tinyint).FieldFilterable()
	info.AddField("Active", "active", db.Tinyint).FieldFilterable()

	info.SetTable("subscription_plans").SetTitle("Subscription Plans").SetDescription("Manage plans")

	formList := planTable.GetForm()
	formList.AddField("ID", "id", db.Int, form.Default).FieldDisplayButCanNotEditWhenUpdate().FieldDisableWhenCreate()
	formList.AddField("Name", "name", db.Varchar, form.Text)
	formList.AddField("Apple ID", "apple_id", db.Varchar, form.Text)
	formList.AddField("Google ID", "google_id", db.Varchar, form.Text)
	formList.AddField("Price", "price", db.Float, form.Number)
	formList.AddField("Currency", "currency", db.Varchar, form.Text)
	formList.AddField("Interval", "interval", db.Varchar, form.SelectSingle).
		FieldOptions(types.FieldOptions{
			{Text: "monthly", Value: "monthly"},
			{Text: "yearly", Value: "yearly"},
		})
	formList.AddField("Description", "description", db.Text, form.TextArea)
	formList.AddField("Is Default", "is_default", db.Tinyint, form.Switch)
	formList.AddField("Active", "active", db.Tinyint, form.Switch)

	formList.SetTable("subscription_plans").SetTitle("Subscription Plans").SetDescription("Manage plans")

	return planTable
}

func GetPlanFeatureLimitTable(ctx *context.Context) table.Table {
	limitTable := table.NewDefaultTable(ctx, table.Config{
		Driver:    db.DriverPostgresql,
		CanAdd:    true,
		Editable:  true,
		Deletable: true,
		PrimaryKey: table.PrimaryKey{
			Type: db.Int,
			Name: table.DefaultPrimaryKeyName,
		},
	})

	info := limitTable.GetInfo()
	info.AddField("ID", "id", db.Int).FieldSortable()
	info.AddField("Plan ID", "plan_id", db.Int).FieldFilterable()
	info.AddField("Feature ID", "feature_id", db.Int).FieldFilterable()
	info.AddField("Limit", "limit", db.Int)

	info.SetTable("plan_feature_limits").SetTitle("Plan Feature Limits").SetDescription("Manage limits per plan per feature")

	formList := limitTable.GetForm()
	formList.AddField("ID", "id", db.Int, form.Default).FieldDisplayButCanNotEditWhenUpdate().FieldDisableWhenCreate()
	formList.AddField("Plan ID", "plan_id", db.Int, form.Number)
	formList.AddField("Feature ID", "feature_id", db.Int, form.Number)
	formList.AddField("Limit", "limit", db.Int, form.Number)

	formList.SetTable("plan_feature_limits").SetTitle("Plan Feature Limits").SetDescription("Manage limits per plan per feature")

	return limitTable
}
