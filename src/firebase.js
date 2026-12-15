// Importar lo necesario de Firebase
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Tu configuración de Firebase
const firebaseConfig = {
  apiKey: "AIzaSyDp9DC9holF1mMxNcUsQxWRwgnccd61n5U",
  authDomain: "control-guardias-2bd77.firebaseapp.com",
  projectId: "control-guardias-2bd77",
  storageBucket: "control-guardias-2bd77.firebasestorage.app",
  messagingSenderId: "1031210459069",
  appId: "1:1031210459069:web:2c1751dd507bd14c353cd4"
};

// Inicializar Firebase
const app = initializeApp(firebaseConfig);

// Exportar los servicios que vamos a usar
export const auth = getAuth(app);        // Login por teléfono
export const db = getFirestore(app);     // Base de datos