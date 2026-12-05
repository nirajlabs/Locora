from rest_framework import serializers
from django.contrib.auth import get_user_model

User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):

	password = serializers.CharField(
		write_only=True,
		min_length=8
	)

	class Meta:
		model = User
		fields = [
			"username",
			"email",
			"password",
			"phone",
			"role",
		]

	def validate_role(self, value):
		if value not in ["CUSTOMER", "VENDOR"]:
			raise serializers.ValidationError(
				"Only customers and vendors can register publicly."
			)
		return value

	def create(self, validated_data):
		password = validated_data.pop("password")
		user = User(**validated_data)
		user.set_password(password)
		user.save()
		return user
