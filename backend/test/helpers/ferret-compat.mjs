// Test-only shim for FerretDB (a MongoDB stand-in that lacks partial indexes).
// Loaded with `node --import` when FERRET_COMPAT=1. Never used by the real app.
import mongoose from 'mongoose'
const original = mongoose.Schema.prototype.index
mongoose.Schema.prototype.index = function (fields, options = {}) {
  const { partialFilterExpression, ...rest } = options
  return original.call(this, fields, partialFilterExpression ? { ...rest, unique: false } : options)
}
