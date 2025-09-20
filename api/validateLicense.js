import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

let app;

// Inicializar Firebase Admin solo una vez
if (!app) {
  app = initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  });
}

const db = getFirestore();

export default async function handler(req, res) {
  // Solo aceptar método POST
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      message: "Método no permitido. Usa POST."
    });
  }

  const { licenseKey, machineId } = req.body;

  // Validar datos de entrada
  if (!licenseKey || !machineId) {
    return res.status(400).json({
      success: false,
      message: "Faltan datos: licenseKey y machineId son requeridos."
    });
  }

  try {
    const code = licenseKey.trim().toUpperCase();
    const licenseRef = db.collection("licenses").doc(code);
    const licenseDoc = await licenseRef.get();

    // Caso: licencia no existe
    if (!licenseDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "Licencia inválida o no encontrada."
      });
    }

    const data = licenseDoc.data();

    // Caso 1: licencia usada en otra computadora
    if (data.used && data.machineId !== machineId) {
      return res.status(403).json({
        success: false,
        message: "Esta licencia ya fue usada en otra computadora.",
        registeredMachine: data.machineId
      });
    }

    // Caso 2: licencia ya activada en esta misma computadora
    if (data.used && data.machineId === machineId) {
      return res.json({
        success: true,
        message: "Licencia válida. Ya estaba activada en esta PC."
      });
    }

    // Caso 3: licencia nueva → activarla
    if (!data.used) {
      await licenseRef.update({
        used: true,
        machineId: machineId,
        activatedAt: new Date().toISOString(),
      });

      return res.json({
        success: true,
        message: "Licencia activada correctamente."
      });
    }
  } catch (error) {
    console.error("Error en validateLicense:", error);
    return res.status(500).json({
      success: false,
      message: "Error interno del servidor."
    });
  }
}
