const app = require('./src/app'); // importing the app instance from app.js
const dotenv = require('dotenv'); // requiring the dotenv module to load environment variables from a .env file
dotenv.config(); // loading environment variables from the .env file
const connectDB = require('./src/db/db'); // importing the connectDB function from db.js

const PORT = process.env.PORT || 3000;

connectDB() // calling the connectDB function to establish a connection to the MongoDB database
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`); // logging a message when the server starts
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB', err); // logging an error message if the connection to MongoDB fails
  });

