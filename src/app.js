const express = require('express'); // requiring the express module
const core = require('cors'); // requiring the cors module for handling cross-origin requests


const app = express(); // creating an instance of express

app.use(core()); // using the cors middleware
app.use(express.json()); // using the express.json middleware to parse JSON request bodies
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`); // logging the request method and URL with a timestamp
    next(); // calling the next middleware in the stack  
});

app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'ONLINE',
        message: 'Server is running smoothly', // sending a JSON response indicating the server is online
        timestamp: new Date().toISOString() // including a timestamp in the response 
    });
});

const hubRoutes = require('./routes/HubRoutes');
app.use('/hub', hubRoutes);

const path = require('path');

// Serve static assets (Nexus_park.css, Nexus_park.js, images) from Nexus_Park_Frontend
const frontendPath = path.join(__dirname, '..', 'Nexus_Park_Frontend');
app.use(express.static(frontendPath));

// Serve Nexus_park.html on root "/"
app.get('/', (req, res) => {
  res.sendFile(path.join(frontendPath, 'Nexus_park.html'));
});



// 5. Phase 4: 404 Not Found Catch-All Middleware (must sit AFTER all valid routes)
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
});

// 6. Phase 4: Centralized Error-Handling Middleware (must stay at the very bottom)
app.use((err, req, res, next) => {
  // Handle malformed JSON syntax in request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Malformed JSON payload in request body.'
    });
  }

  // Handle Mongoose validation errors cleanly
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((val) => val.message);
    return res.status(400).json({
      success: false,
      message: messages.join(', ')
    });
  }

  console.error('Server Error:', err.stack);
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});



module.exports = app; // exporting the app instance for use in other files