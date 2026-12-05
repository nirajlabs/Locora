from django.contrib import admin
from django.urls import path, include

urlpatterns = [ 
    path("admin/", admin.site.urls),

    # Vendor APIs
    path("api/vendors/", include("vendors.urls")),

    # Authentication APIs
    path("api/accounts/", include("accounts.urls")),
]