// App.js
import "react-native-gesture-handler";
import React, { useEffect } from "react";
import { StatusBar, Platform } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import RootNavigator from "./navigation/RootNavigator";
import { PatientProvider } from "./context/PatientContext";
import { initLearning } from "./utils/learningStore";

export default function App() {
  useEffect(() => {
    initLearning(); // load saved user learning on app start
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PatientProvider>
          <NavigationContainer>
            <StatusBar barStyle={Platform.OS === "ios" ? "dark-content" : "light-content"} />
            <RootNavigator />
          </NavigationContainer>
        </PatientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
