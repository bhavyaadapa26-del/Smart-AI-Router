🧭 Smart AI Router

AI-Powered Travel Discovery and Intelligent Route Planning Platform

Smart AI Router is an AI-powered travel companion designed to make exploring India easier and smarter. It combines Google's Gemini API with intelligent travel assistance to help users discover destinations, plan journeys, explore nearby attractions, and generate personalized travel itineraries.

The platform aims to simplify travel planning by bringing destination intelligence, route planning, weather context, and multilingual AI assistance into one application.

---

✨ Key Features

- AI Travel Assistant: Get intelligent travel-related answers powered by Google's Gemini API.
- Destination Discovery: Explore tourist destinations across India and receive destination insights.
- Smart Route Planning: Plan journeys between locations with route alternatives.
- Must-Visit Places: Discover interesting tourist attractions along your journey.
- AI Itinerary Generator: Generate personalized travel itineraries based on duration, budget, and travel preferences.
- Weather Information: Access weather-related context for travel planning.
- Multilingual Support: Interact with the AI travel assistant in English, Hindi, and Telugu.
- Interactive Maps: Explore locations and travel routes through map integrations.

🛠️ Technology Stack

Category| Technologies
Frontend| React, TypeScript
Styling| Tailwind CSS
Backend| Node.js, Express.js
AI Integration| Google Gemini API
Database / Backend Services| Firebase
Validation| Zod
Maps| Leaflet, Google Maps
Routing| OSRM
Build Tool| Vite

🏗️ Project Architecture

The application follows a frontend-backend architecture.

1. Frontend: React provides the user interface and interactive travel experience.
2. Backend: Express.js handles API requests and application logic.
3. AI Processing: Google's Gemini API processes travel-related queries and generates intelligent responses.
4. External Services: Mapping and routing integrations provide geographical and journey-related information.
5. Firebase: Provides configured backend and security-related services.

🚀 Getting Started

Prerequisites

- Node.js
- npm
- Google Gemini API key
- Git

1. Clone the repository

git clone https://github.com/bhavyaadapa26-del/Smart-AI-Router.git

2. Navigate to the project

cd Smart-AI-Router

3. Install dependencies

npm install

4. Configure environment variables

Create a ".env" file in the project root.

Add the required configuration:

GEMINI_API_KEY=your_gemini_api_key
APP_URL=http://localhost:3000
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key

Obtain your Gemini API key from Google AI Studio.

Keep your actual API keys private. Never upload your ".env" file to GitHub.

5. Run the application

npm run dev

Open the local URL displayed in your terminal.

🔐 Security

- Gemini API credentials are configured through server-side environment variables.
- Environment files containing secrets should not be committed.
- Request validation is implemented using Zod.
- Firebase security rules are included in the repository.

🎯 Project Objectives

- Make travel planning more accessible and convenient.
- Use Generative AI to provide personalized travel assistance.
- Help travelers discover destinations and attractions across India.
- Simplify journey planning through intelligent recommendations.

🔮 Future Enhancements

- Personalized AI travel recommendations.
- Improved destination intelligence.
- Advanced travel budget estimation.
- More regional language support.
- Enhanced route optimization.
- User profiles and saved itineraries.

👩‍💻 Developer

Bhavya Adapa

Computer Science and Machine Learning Student
Bhoj Reddy Engineering College, Hyderabad

GitHub: "@bhavyaadapa26-del" (https://github.com/bhavyaadapa26-del)

---

Building smarter travel experiences with Artificial Intelligence.