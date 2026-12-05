from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied

from .models import Vendor
from .serializers import VendorSerializer


class VendorRegistrationView(generics.CreateAPIView):

    queryset = Vendor.objects.all()
    serializer_class = VendorSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):

        if self.request.user.role != "VENDOR":
            raise PermissionDenied(
                "Only vendor accounts can register a business."
            )

        serializer.save(owner=self.request.user)
        