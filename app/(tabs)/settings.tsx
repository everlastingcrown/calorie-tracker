import { Alert, Platform, Pressable, Share, Text, View } from "react-native";
import { ExportService } from "@/services/export/ExportService";
import { getDatabase } from "@/db/database";

async function handleExport() {
  if (Platform.OS === "web") {
    Alert.alert("Not supported", "Data export is not available on web.");
    return;
  }
  try {
    const json = new ExportService(getDatabase()).exportAsJson();
    await Share.share({ message: json, title: "calorie-tracker-backup.json" });
  } catch {
    Alert.alert("Export failed", "Unable to export data. Please try again.");
  }
}

export default function SettingsScreen() {
  return (
    <View className="flex-1 bg-white px-6 pt-12">
      <Text className="text-2xl font-bold mb-8">Settings</Text>
      <Pressable
        onPress={handleExport}
        className="bg-blue-600 rounded-lg py-3 px-5 items-center"
      >
        <Text className="text-white font-semibold text-base">
          Export data as JSON
        </Text>
      </Pressable>
    </View>
  );
}
