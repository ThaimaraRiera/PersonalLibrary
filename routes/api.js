'use strict';

const { MongoClient, ObjectId } = require('mongodb');

let client;
let db;
let books;

async function connectOnce() {
  if (books) return books;
  const uri = process.env.MONGODB_URI || process.env.DB;
  if (!uri) throw new Error('DB/MONGODB_URI env missing');
  client = new MongoClient(uri);
  await client.connect();
  db = client.db();
  books = db.collection('books');
  await books.createIndex({ title: 1 });
  return books;
}

module.exports = function (app) {
  app.route('/api/books')
    .get(async function (req, res) {
      try {
        const col = await connectOnce();
        const docs = await col.find({}, { projection: { title: 1, comments: 1 } }).toArray();
        const out = docs.map(d => ({
          _id: d._id,
          title: d.title,
          commentcount: Array.isArray(d.comments) ? d.comments.length : 0
        }));
        return res.json(out);
      } catch (e) {
        return res.status(500).json({ error: 'server error' });
      }
    })
    .post(async function (req, res) {
      try {
        const col = await connectOnce();
        const title = req.body?.title;
        if (!title) return res.send('missing required field title');
        const result = await col.insertOne({ title, comments: [] });
        return res.json({ _id: result.insertedId, title });
      } catch (e) {
        return res.status(500).json({ error: 'server error' });
      }
    })
    .delete(async function (req, res) {
      try {
        const col = await connectOnce();
        await col.deleteMany({});
        return res.send('complete delete successful');
      } catch (e) {
        return res.status(500).json({ error: 'server error' });
      }
    });

  app.route('/api/books/:id')
    .get(async function (req, res) {
      try {
        const col = await connectOnce();
        const id = req.params.id;
        if (!ObjectId.isValid(id)) return res.send('no book exists');
        const doc = await col.findOne({ _id: new ObjectId(id) });
        if (!doc) return res.send('no book exists');
        return res.json({ _id: doc._id, title: doc.title, comments: doc.comments || [] });
      } catch (e) {
        return res.status(500).json({ error: 'server error' });
      }
    })
    .post(async function (req, res) {
      try {
        const col = await connectOnce();
        const id = req.params.id;
        const comment = req.body?.comment;

        if (!comment) return res.send('missing required field comment');
        if (!ObjectId.isValid(id)) return res.send('no book exists');

        const filter = { _id: new ObjectId(id) };

        const upd = await col.updateOne(filter, { $push: { comments: comment } });

        if (upd.matchedCount === 0) return res.send('no book exists');

        const doc = await col.findOne(filter, { projection: { title: 1, comments: 1 } });
        return res.json({
          _id: doc._id,
          title: doc.title,
          comments: Array.isArray(doc.comments) ? doc.comments : []
        });
      } catch (e) {
        return res.status(500).json({ error: 'server error' });
      }
    })
    .delete(async function (req, res) {
      try {
        const col = await connectOnce();
        const id = req.params.id;
        if (!ObjectId.isValid(id)) return res.send('no book exists');
        const del = await col.deleteOne({ _id: new ObjectId(id) });
        if (del.deletedCount === 0) return res.send('no book exists');
        return res.send('delete successful');
      } catch (e) {
        return res.status(500).json({ error: 'server error' });
      }
    });
};
