const express = require('express');
const { GoogleGenAI, Type } = require('@google/genai');
const path = require('path');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

app.post('/api/check-math', async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: 'No se recibió imagen' });
    }

    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');

    const prompt = `
      Analiza la imagen en busca de operaciones matemáticas escritas (a mano o impresas) que tengan un resultado propuesto (ejemplo: "2 + 2 = 4" o "5 x 3 = 12").
      Ignora operaciones sin signo igual o sin resultado escrito.
      Para cada operación encontrada:
      1. Evalúa si el resultado escrito es matemáticamente correcto.
      2. Si es incorrecta (isCorrect = false), escribe en "feedback" una explicación corta y clara de en qué consistió el error y cuál es el resultado correcto. Si es correcta, pon "".
      3. Devuelve su cuadro delimitador (box_2d) normalizado en escala de 0 a 1000 en formato [ymin, xmin, ymax, xmax].
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        prompt,
        {
          inlineData: {
            data: base64Data,
            mimeType: 'image/jpeg'
          }
        }
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          description: 'Lista de operaciones matemáticas detectadas en la imagen',
          items: {
            type: Type.OBJECT,
            properties: {
              equation: { type: Type.STRING, description: 'La operación leída' },
              isCorrect: { type: Type.BOOLEAN, description: 'True si es correcta, false si es incorrecta' },
              feedback: { type: Type.STRING, description: 'Explicación breve del fallo y resultado correcto si es incorrecta' },
              box_2d: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
                description: 'Coordenadas [ymin, xmin, ymax, xmax] de 0 a 1000'
              }
            },
            required: ['equation', 'isCorrect', 'feedback', 'box_2d']
          }
        }
      }
    });

    const results = JSON.parse(response.text);
    res.json({ operations: results });
  } catch (error) {
    console.error('Error con Gemini:', error);
    res.status(500).json({ error: 'Error procesando la imagen' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor corriendo en puerto ${PORT}`));
