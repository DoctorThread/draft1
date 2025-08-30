import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import HomeScreen from "../screens/HomeScreen";
import DumpOrganiseScreen from "../screens/DumpOrganiseScreen";
import PatientListScreen from "../screens/PatientListScreen";
import PatientProfileScreen from "../screens/PatientProfileScreen";
import HandoverScreen from "../screens/HandoverScreen";

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Home" component={HomeScreen} options={{ title: "Ward Assistant" }} />
      <Stack.Screen name="DumpOrganise" component={DumpOrganiseScreen} options={{ title: "Dump & Organise" }} />
      <Stack.Screen name="PatientList" component={PatientListScreen} options={{ title: "Patients" }} />
      <Stack.Screen name="PatientProfile" component={PatientProfileScreen} options={{ title: "Patient Profile" }} />
      <Stack.Screen name="Handover" component={HandoverScreen} options={{ title: "Handover Summary" }} />
    </Stack.Navigator>
  );
}
