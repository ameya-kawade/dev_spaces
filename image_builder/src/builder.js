import fs from 'fs/promises';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { config } from './config.js';
import { logger } from './logger.js';
import { validateJob } from './validator.js';
import { generateFlake } from './flakeGenerator.js';

const execFileAsync = promisify(execFile);

/**
 * Builds an OCI image tarball using Nix flakes and dockerTools.buildLayeredImage
 * @param {Object} jobData 
 */
export async function buildImage(jobData) {
  logger.info('Worker', `Validating job ${jobData?.jobId}`);
  validateJob(jobData);

  const jobId = jobData.jobId;
  const buildDir = path.resolve(`${config.tempDirPrefix}${jobId}`);

  try {
    // Step 1: Create temporary build directory
    logger.info('Worker', `Creating temporary build directory: ${buildDir}`);
    await fs.mkdir(buildDir, { recursive: true });

    // Step 2: Generate flake.nix
    logger.info('Worker', 'Generating flake');
    const flakeContent = generateFlake(jobData);
    const flakePath = path.join(buildDir, 'flake.nix');
    await fs.writeFile(flakePath, flakeContent, 'utf-8');

    // Step 3: Run nix build
    logger.info('Worker', 'Running nix build');
    const nixArgs = [
      'build',
      '.#default',
      '--extra-experimental-features', 'nix-command flakes',
      '--out-link', path.join(buildDir, 'result')
    ];

    try {
      const { stdout, stderr } = await execFileAsync(config.nixBin, nixArgs, {
        cwd: buildDir,
        env: { ...process.env },
      });
      if (stdout) logger.info('Builder', stdout.trim());
      if (stderr) logger.info('Builder', stderr.trim());
    } catch (nixErr) {
      logger.error('Worker', `Nix build failed for job ${jobId}`, nixErr);
      throw new Error(`Nix build execution failed: ${nixErr.message}`);
    }

    // Step 4: Export/Verify Image
    const resultLink = path.join(buildDir, 'result');
    const resultExists = await fs.stat(resultLink).then(() => true).catch(() => false);

    if (!resultExists) {
      throw new Error(`Build output target ${resultLink} was not created.`);
    }

    const realPath = await fs.realpath(resultLink);
    logger.info('Worker', `Image exported: ${realPath}`);

    // Export image to mounted output directory for local testing
    const outputDir = path.resolve(process.cwd(), 'output');
    await fs.mkdir(outputDir, { recursive: true });
    const targetPath = path.join(outputDir, `${jobData.imageName}-${jobId}.tar.gz`);
    logger.info('Worker', `Copying built image to output mount: ${targetPath}`);
    await fs.copyFile(realPath, targetPath);

    return {
      success: true,
      jobId,
      imageName: jobData.imageName,
      outputPath: targetPath
    };
  } finally {
    // Step 5: Delete temporary directory and clean up intermediate files
    logger.info('Worker', 'Cleaning temporary files');
    try {
      await fs.rm(buildDir, { recursive: true, force: true });
    } catch (cleanupErr) {
      logger.error('Worker', `Failed to clean build directory ${buildDir}`, cleanupErr);
    }
  }
}

/**
 * Pushes a built docker-archive image to the registry using skopeo
 * @param {string} imageName 
 * @param {string} outputPath 
 */
export async function pushImage(imageName, outputPath) {
  const registryUrl = config.registryUrl || 'localhost:5000';
  const destVerifyTls = config.registryTlsVerify ? 'true' : 'false';
  const destImageRef = `${registryUrl}/${imageName}:latest`;

  logger.info('Worker', `Pushing image from ${outputPath} to registry at ${destImageRef}`);

  const skopeoArgs = [
    'copy',
    `--dest-tls-verify=${destVerifyTls}`,
    `docker-archive:${outputPath}`,
    `docker://${destImageRef}`
  ];

  try {
    const { stdout, stderr } = await execFileAsync('skopeo', skopeoArgs);
    if (stdout) logger.info('Builder', stdout.trim());
    if (stderr) logger.info('Builder', stderr.trim());
  } catch (err) {
    logger.error('Worker', `Skopeo push failed for image ${imageName}`, err);
    throw new Error(`Skopeo push execution failed: ${err.message}`);
  }

  return destImageRef;
}
