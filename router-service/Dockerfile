# Build stage / Runtime stage
FROM node:20-alpine

# Set to production mode
ENV NODE_ENV=production

# Create app directory
WORKDIR /usr/src/app

# Copy dependency definitions
COPY package*.json ./

# Install only production dependencies
RUN npm ci --only=production

# Copy application source code
COPY src/ ./src/

# Use a non-root user for execution
USER node

# Expose the service port (defaults to 8080)
EXPOSE 8080

# Command to run the application
ENTRYPOINT [ "node", "src/app.js" ]
