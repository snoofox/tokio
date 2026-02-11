import React, { useState } from "react";
import { ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { useAuth } from "@/ctx/auth";
import { router } from "expo-router";
import { useRegions } from "@/hooks/use-regions";

export default function PersonalInfoScreen() {
  const theme = useTheme<Theme>();
  const { user, updateProfile } = useAuth();

  const [name, setName] = useState(user?.Name || "");
  const [age, setAge] = useState(user?.Age?.toString() || "");
  const [gender, setGender] = useState(user?.Gender || "");
  const [region, setRegion] = useState(user?.Region || "");
  const { regions } = useRegions();
  const [loading, setLoading] = useState(false);

  const handleUpdate = async () => {
    if (!name.trim()) {
      Alert.alert("Error", "Name cannot be empty");
      return;
    }

    setLoading(true);
    const result = await updateProfile({
      Name: name,
      Age: parseInt(age, 10) || 0,
      Gender: gender,
      Region: region,
    });
    setLoading(false);

    if (result.ok) {
      Alert.alert("Success", "Profile updated successfully");
      router.back();
    } else {
      Alert.alert("Error", result.error || "Failed to update profile");
    }
  };

  return (
    <Box flex={1} backgroundColor="background">
      <ScrollView contentContainerStyle={{ padding: theme.spacing.m }}>
        <Text variant="subheader" marginBottom="m">
          Update your information
        </Text>

        <Card padding="m" variant="flat" backgroundColor="card">
          <Box marginBottom="m">
            <Text variant="caption" marginBottom="xs">
              Full Name
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                padding: 12,
                color: theme.colors.foreground,
                backgroundColor: theme.colors.input,
              }}
              value={name}
              onChangeText={setName}
              placeholder="Your Name"
              placeholderTextColor={theme.colors.mutedForeground}
            />
          </Box>

          <Box marginBottom="m">
            <Text variant="caption" marginBottom="xs">
              Email (Cannot be changed)
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                padding: 12,
                color: theme.colors.mutedForeground,
                backgroundColor: theme.colors.muted,
              }}
              value={user?.Email}
              editable={false}
            />
          </Box>

          <Box marginBottom="m">
            <Text variant="caption" marginBottom="xs">
              Age
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                padding: 12,
                color: theme.colors.foreground,
                backgroundColor: theme.colors.input,
              }}
              value={age}
              onChangeText={setAge}
              keyboardType="numeric"
              placeholder="Your Age"
              placeholderTextColor={theme.colors.mutedForeground}
            />
          </Box>

          <Box marginBottom="m">
            <Text variant="caption" marginBottom="xs">
              Gender
            </Text>
            <Box flexDirection="row" gap="s">
              {["male", "female", "other"].map((g) => (
                <TouchableOpacity
                  key={g}
                  onPress={() => setGender(g)}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 8,
                    borderWidth: 2,
                    borderColor: gender === g ? theme.colors.primary : theme.colors.border,
                    backgroundColor: gender === g ? theme.colors.primary : "transparent",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color:
                        gender === g ? theme.colors.primaryForeground : theme.colors.foreground,
                      fontWeight: "700",
                      textTransform: "capitalize",
                    }}
                  >
                    {g}
                  </Text>
                </TouchableOpacity>
              ))}
            </Box>
          </Box>

          <Select
            label="Region"
            value={region}
            onValueChange={setRegion}
            options={regions.map((r) => ({ label: r.Code, value: r.Code }))}
            placeholder="Select your region"
            marginBottom="l"
          />

          <TouchableOpacity onPress={handleUpdate} disabled={loading}>
            <Box
              backgroundColor="primary"
              padding="m"
              borderRadius="m"
              alignItems="center"
              justifyContent="center"
              flexDirection="row"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
                elevation: 4,
              }}
            >
              {loading ? (
                <ActivityIndicator color={theme.colors.primaryForeground} />
              ) : (
                <>
                  <MaterialIcons
                    name="save"
                    size={20}
                    color={theme.colors.primaryForeground}
                    style={{ marginRight: 8 }}
                  />
                  <Text variant="buttonLabel" color="primaryForeground" fontWeight="800">
                    Save Changes
                  </Text>
                </>
              )}
            </Box>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </Box>
  );
}
