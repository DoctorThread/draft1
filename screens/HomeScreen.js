import React from "react";
import { View, Text, SafeAreaView, Platform, StyleSheet, TouchableOpacity } from "react-native";

export default function HomeScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>DocAssist</Text>

        <TouchableOpacity style={styles.card} onPress={() => navigation.navigate("DumpOrganise")}>
          <Text style={styles.cardTitle}>Dump & Organise</Text>
          <Text style={styles.cardBody}>Paste the ward round plan, and organise into patients and jobs.</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.card} onPress={() => navigation.navigate("PatientList")}>
          <Text style={styles.cardTitle}>Patient List</Text>
          <Text style={styles.cardBody}>View all patients and jump into profiles.</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.card} onPress={() => navigation.navigate("Handover")}>
          <Text style={styles.cardTitle}>Handover Summary</Text>
          <Text style={styles.cardBody}>See all outstanding jobs across patients.</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff", paddingTop: Platform.OS === "android" ? 32 : 0 },
  container: { flex: 1, padding: 16 },
  title: { fontSize: 28, fontWeight: "700", marginVertical: 12 },
  card: {
    borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 16, padding: 16, marginBottom: 12, backgroundColor: "#fff",
    shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  cardTitle: { fontSize: 18, fontWeight: "600" },
  cardBody: { marginTop: 6, color: "#666" },
});
