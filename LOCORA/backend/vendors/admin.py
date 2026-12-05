from django.contrib import admin
from .models import Vendor


@admin.register(Vendor)
class VendorAdmin(admin.ModelAdmin):

    list_display = (
        "business_name",
        "owner",
        "category",
        "phone",
        "city",
        "status",
        "created_at",
    )

    list_filter = (
        "status",
        "category",
        "city",
    )

    search_fields = (
        "business_name",
        "owner__username",
        "phone",
        "email",
    )

    list_editable = ("status",)