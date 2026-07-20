# Build stage / Runtime stage
FROM node:20-alpine

# Set to production mode
ENV NODE_ENV=production

# 1. Initialize the working directory
WORKDIR /home/node/app

# 2. Fix the directory ownership while still root so the node user can write to it
RUN chown -R node:node /home/node/app

# 3. Switch to the unprivileged user before running npm installation
USER node

# 4. Copy package files and hand ownership to the node user
COPY --chown=node:node package*.json ./

# 5. Clean-install only production dependencies safely (using the updated flag)
RUN npm ci --omit=dev

# 6. Copy application source code and templates with proper ownership
COPY --chown=node:node src/ ./src/
COPY --chown=node:node ./templates ./templates

# Expose the service port
EXPOSE 3000

# Command to run the application
ENTRYPOINT [ "node", "src/app.js" ]
