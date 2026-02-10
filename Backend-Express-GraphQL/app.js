const express = require("express");
const bodyParser = require("body-parser");
const path = require("path");
const mongoose = require("mongoose");
const multer = require("multer");
const { clearImage } = require("./util/file")

const compression = require("compression")

const graphqlHttp = require("express-graphql").graphqlHTTP;
const graphqlSchema = require("./graphql/schema");
const graphqlResolvers = require("./graphql/resolvers");

const auth = require("./middleware/auth");

const app = express();

const fileStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "images");
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  },
});
const fileFilter = (req, file, cb) => {
  if (
    file.mimetype === "image/png" ||
    file.mimetype === "image/jpg" ||
    file.mimetype === "image/jpeg"
  ) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

app.use(compression());

//app.use(bodyParser.urlencoded()); // x-www-form-urlencoded <form>
app.use(bodyParser.json()); //application/json

app.use(
  multer({ storage: fileStorage, fileFilter: fileFilter }).single("image"),
); //for file upload handling

app.use("/images", express.static(path.join(__dirname, "images"))); //to serve static files

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); // '*' it's for all domains allows //cors error avoiding
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, PATCH, DELETE",
  );
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization"); //allows client to set the Content-Type
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

app.use(auth); //middleware to check authentication for each request, sets req.isAuth and req.userId
//make sure it's used before graphqlHttp middleware

app.put("/post-image", (req, res, next) => {
  if (!req.isAuth) {
    const error = new Error("Not authenticated!");
    error.statusCode = 401;
    throw error;
  }
  if (!req.file) {
    return res.status(200).json({ message: "No file provided!" });
  }
  if (req.body.oldPath) {
    clearImage(req.body.oldPath);
  }
  return res
    .status(201)
    .json({ message: "File stored.", filePath: req.file.path });
});

app.use(
  "/graphql",
  graphqlHttp({
    schema: graphqlSchema,
    rootValue: graphqlResolvers,
    graphiql: true,
    customFormatErrorFn(err) {
      if (!err.originalError) {
        return err;
      }
      const data = err.originalError.data;
      const message = err.message || "An error occurred.";
      const code = err.originalError.code || 500;
      return { message: message, status: code, data: data };
    },
  }),
);

app.use((error, req, res, next) => {
  console.log(error);
  const status = error.statusCode || 500; //500 internal server error
  const message = error.message;
  const data = error.data; //validation errors
  res.status(status).json({ message: message, data: data });
}); //error handling midleware

// const connectToMongoose = async () => {
//   try {
//     await mongoose.connect(
//        `mongodb+srv://${process.env.MONGO_USER}:${process.env.MONGO_PASSWORD}@cluster0.ibixxue.mongodb.net/${process.env.MONGO_DEFAULT_DATABASE}?appName=Cluster0`,
//     );
//     console.log("Connected to MongoDB!");
//     const server = app.listen(8080);
//     const io = require("./socket").init(server);
//     io.on("connection", (socket) => {
//       console.log("Client connected");
//     });
//   } catch (err) {
//     console.log("Error connecting to MongoDB:", err);
//   }
// };

mongoose
  .connect(
    `mongodb+srv://${process.env.MONGO_USER}:${process.env.MONGO_PASSWORD}@cluster0.ibixxue.mongodb.net/${process.env.MONGO_DEFAULT_DATABASE}?appName=Cluster0`,
  )
  .then((result) => {
    console.log("Connected to MongoDB!");
    app.listen(process.env.PORT || 8080, () => {
      console.log("Server is listening on port 8080");
    });
  })
  .catch((err) => console.log(err));
