import AsyncStorage from "@react-native-async-storage/async-storage";

/** Browsers keep the sign-in in their own storage for this website. */
export const sessionStore = AsyncStorage;
