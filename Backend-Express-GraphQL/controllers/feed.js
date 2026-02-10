const fs = require("fs");
const path = require("path");
const { validationResult } = require("express-validator");

const getIO = require('../socket').getIO;

const User = require("../models/user");
const Post = require("../models/post");

exports.getPosts = async (req, res, next) => {
  const currentPage = req.query.page || 1;
  const perPage = 2;
  try {
    const totalItems = await Post.find().countDocuments();
    const posts = await Post.find()
      .populate("creator")
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * perPage)
      .limit(perPage);

    res.status(200).json({
      message: "Posts fetched.",
      posts: posts,
      totalItems: totalItems,
    });
  } catch (err) {
    if (!err.statusCode) {
      err.statusCode = 500;
    }
    next(err);
  }
};

exports.createPost = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    //we have validation errors
    const error = new Error("Validation failed, entered data is incorrect.");
    error.statusCode = 422;
    throw error;
  }
  if (!req.file) {
    const error = new Error("No image provided.");
    error.statusCode = 422;
    throw error;
  }
  const imageUrl = req.file.path.replace("\\", "/"); //to make it work on windows too
  const title = req.body.title;
  const content = req.body.content;
  let creator;
  const post = new Post({
    title: title,
    content: content,
    imageUrl: imageUrl,
    creator: req.userId, //set in auth middleware
  });
  try {
    const postCreated = await post.save();
    const userCreator = await User.findById(req.userId);
    userCreator.posts.push(postCreated);
    await userCreator.save();
    const io = getIO(); 
    io.emit("posts", {
      action: "create",
      post: { ...postCreated._doc, creator: { _id: userCreator._id, name: userCreator.name, createdAt: userCreator.createdAt } },
    });
    res.status(201).json({
      //201 for resurce creaded success
      message: "Post created successfully!",
      post: postCreated,
      creator: { _id: userCreator._id, name: userCreator.name },
    });
  } catch (err) {
    if (!err.statusCode) {
      err.statusCode = 500;
    }
    next(err);
  }
};

exports.getPost = async (req, res, next) => {
  const postId = req.params.postId;
  try {
    const post = await Post.findById(postId);
    if (!post) {
      const error = new Error("Post not found.");
      error.statusCode = 404;
      throw error;
    }
    res.status(200).json({ message: "Post fetched.", post: post });
  } catch (err) {
    if (!err.statusCode) {
      err.statusCode = 500;
    }
    next(err);
  }
};

exports.updatePost = async (req, res, next) => {
  const postId = req.params.postId;
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    //we have validation errors
    const error = new Error("Validation failed, entered data is incorrect.");
    error.statusCode = 422;
    throw error;
  }
  console.log("req.body: ", req.body);
  const title = req.body.title;
  const content = req.body.content;
  let imageUrl = req.body.image; //in case we don't update the image, from front-end we get the old image path in body
  if (req.file) {
    imageUrl = req.file.path.replace("\\", "/"); //to make it work on windows too
  }
  if (!imageUrl) {
    const error = new Error("No image provided.");
    error.statusCode = 422;
    throw error;
  }
  try {
    const post = await Post.findById(postId);
    if (!post) {
      const error = new Error("Post not found.");
      error.statusCode = 404;
      throw error;
    }
    if (post.creator.toString() !== req.userId) {
      const error = new Error("Not authorized to edit this post.");
      error.statusCode = 403;
      throw error;
    }
    if (imageUrl !== post.imageUrl) {
      clearImage(post.imageUrl);
    }
    post.title = title;
    post.content = content;
    post.imageUrl = imageUrl;
    const result = await post.save();
    const io = getIO();
    io.emit("posts", { action: "update", post: result });
    res.status(200).json({ message: "Post updated!", post: result });
  } catch (err) {
    if (!err.statusCode) {
      err.statusCode = 500;
    }
    next(err);
  }
};

exports.deletePost = async (req, res, next) => {
  const postId = req.params.postId;
  try {
    const post = await Post.findById(postId);
    if (!post) {
      const error = new Error("Post not found.");
      error.statusCode = 404;
      throw error;
    }
    //check logged in user
    if (post.creator._id.toString() !== req.userId) {
      const error = new Error("Not authorized to delete this post.");
      error.statusCode = 403;
      throw error;
    }
    const deletedPost = await Post.findByIdAndDelete(postId);
    clearImage(deletedPost.imageUrl);
    const user = await User.findById(req.userId);
    user.posts.pull(postId);
    await user.save();
    const io = getIO();
    io.emit("posts", { action: "delete", post: postId });
    res.status(200).json({ message: "Post deleted." });
  } catch (err) {
    if (!err.statusCode) {
      err.statusCode = 500;
    }
    next(err);
  }
};

const clearImage = (filePath) => {
  filePath = path.join(__dirname, "..", filePath);
  fs.unlink(filePath, (err) => {
    if (err) {
      console.log(err);
    }
  });
};
