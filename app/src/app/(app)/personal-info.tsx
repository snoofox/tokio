import React, { useState } from "react";
import { ScrollView, TouchableOpacity, Alert } from "react-native";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useAuth, User, AuthResult } from "@/ctx/auth";
import { router } from "expo-router";
import { useRegions } from "@/hooks/use-regions";
import PersonalInfoSkeleton from "@/components/skeletons/personal-skeleton";
import { Region } from "@/types/api";

interface PersonalInfoFormProps {
  user: User;
  regions: Region[];
  updateProfile: (data: {
    Name?: string;
    Age?: number;
    Gender?: string;
    Region?: string;
  }) => Promise<AuthResult>;
  theme: Theme;
}

function PersonalInfoForm({ user, regions, updateProfile, theme }: PersonalInfoFormProps) {
  const [name, setName] = useState(user.Name || "");
  const [age, setAge] = useState(user.Age?.toString() || "");
  const [gender, setGender] = useState(user.Gender || "");
  const [region, setRegion] = useState(user.Region || "");
  const [loading, setLoading] = useState(false);

  const handleUpdate = async () => {
    if (!name.trim()) {
      Alert.alert("Error", "Name cannot be empty");
      return;
    }

    const ageNum = parseInt(age, 10);
    if (isNaN(ageNum) || ageNum < 13) {
      Alert.alert("Error", "You must be at least 13 years old");
      return;
    }

    setLoading(true);
    const result = await updateProfile({
      Name: name,
      Age: ageNum,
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
    <ScrollView
      contentContainerStyle={{
        padding: theme.spacing.l,
        paddingTop: theme.spacing.xl,
        paddingBottom: theme.spacing.xxl,
      }}
    >
      <Box alignItems="center" marginBottom="l">
        <Box
          width={100}
          height={100}
          borderRadius="full"
          backgroundColor="accent"
          alignItems="center"
          justifyContent="center"
          style={{
            shadowColor: theme.colors.shadow,
            shadowOffset: { width: 4, height: 4 },
            shadowOpacity: 1,
            shadowRadius: 0,
            elevation: 4,
          }}
        >
          <MaterialIcons name="person" size={48} color={theme.colors.primary} />
        </Box>
        <Text variant="subheader" marginTop="m" fontWeight="700">
          {user.Name || "Your Profile"}
        </Text>
        <Text variant="caption" color="mutedForeground" marginTop="xs">
          {user.Email}
        </Text>
      </Box>

      <Card padding="l" variant="elevated" backgroundColor="card">
        <Text variant="body" fontWeight="700" marginBottom="m">
          Personal Information
        </Text>

        <Input
          label="Full Name"
          value={name}
          onChangeText={setName}
          placeholder="Your Name"
          marginBottom="m"
        />

        <Box marginBottom="m">
          <Text variant="body" marginBottom="s" fontWeight="700">
            Email
          </Text>
          <Box
            borderWidth={3}
            borderColor="border"
            borderRadius="s"
            backgroundColor="muted"
            paddingHorizontal="m"
            height={52}
            justifyContent="center"
            style={{
              shadowColor: theme.colors.shadow,
              shadowOffset: { width: 3, height: 3 },
              shadowOpacity: 1,
              shadowRadius: 0,
              elevation: 1,
            }}
          >
            <Text color="mutedForeground" fontWeight="500">
              {user.Email}
            </Text>
          </Box>
          <Text variant="caption" color="mutedForeground" marginTop="xs">
            Email cannot be changed
          </Text>
        </Box>

        <Input
          label="Age"
          value={age}
          onChangeText={setAge}
          keyboardType="numeric"
          placeholder="Your Age"
          marginBottom="m"
        />

        <Box marginBottom="m">
          <Text variant="body" marginBottom="s" fontWeight="700">
            Gender
          </Text>
          <Box flexDirection="row" gap="s">
            {["male", "female", "other"].map((g) => (
              <TouchableOpacity key={g} onPress={() => setGender(g)} style={{ flex: 1 }}>
                <Box
                  padding="m"
                  borderRadius="s"
                  borderWidth={3}
                  borderColor={gender === g ? "ring" : "border"}
                  backgroundColor={gender === g ? "primary" : "input"}
                  alignItems="center"
                  style={{
                    shadowColor: theme.colors.shadow,
                    shadowOffset: { width: 3, height: 3 },
                    shadowOpacity: 1,
                    shadowRadius: 0,
                    elevation: gender === g ? 3 : 1,
                  }}
                >
                  <Text
                    color={gender === g ? "primaryForeground" : "foreground"}
                    fontWeight="700"
                    style={{ textTransform: "capitalize" }}
                  >
                    {g}
                  </Text>
                </Box>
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

        <Button
          label="Save Changes"
          onPress={handleUpdate}
          isLoading={loading}
          disabled={loading}
          block
        />
      </Card>
    </ScrollView>
  );
}

export default function PersonalInfoScreen() {
  const theme = useTheme<Theme>();
  const { user, updateProfile } = useAuth();
  const { regions } = useRegions();

  if (!user) {
    return <PersonalInfoSkeleton />;
  }

  return (
    <Box flex={1} backgroundColor="background">
      <Box flex={1} width="100%" maxWidth={600} alignSelf="center">
        <PersonalInfoForm
          user={user}
          regions={regions}
          updateProfile={updateProfile}
          theme={theme}
          key={user.ID}
        />
      </Box>
    </Box>
  );
}
