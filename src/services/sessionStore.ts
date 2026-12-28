import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { secureSessions } from "./secureSessions";

/** Phones keep the sign-in in the system's secure storage. */
export const sessionStore = secureSessions({ get: SecureStore.getItemAsync, set: SecureStore.setItemAsync, remove: SecureStore.deleteItemAsync }, AsyncStorage);
