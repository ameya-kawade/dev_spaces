import asyncio
import json
import logging
import time

logger = logging.getLogger(__name__)

async def run_nix_search(query: str, nixpkgs_ref: str, timeout: int = 120) -> dict:
    """
    Run `nix search` against nixpkgs_ref for a query.
    Returns: parsed JSON output or empty dictionary.
    """
    cmd = [
        "nix", "search",
        nixpkgs_ref,
        query,
        "--json",
        "--no-update-lock-file",
        "--extra-experimental-features", "nix-command flakes"
    ]
    
    start_time = time.monotonic()
    
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
    except FileNotFoundError as e:
        logger.error("Nix command not found. Is Nix installed and added to PATH?")
        raise FileNotFoundError("Nix executable not found. Make sure Nix is installed and nix-daemon is running.") from e

    try:
        stdout_bytes, stderr_bytes = await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except asyncio.TimeoutError as e:
        try:
            proc.kill()
            await proc.wait()
        except Exception:
            pass
        raise TimeoutError(f"Nix search query '{query}' timed out after {timeout} seconds") from e

    duration = time.monotonic() - start_time
    if duration > 30.0:
        logger.warning(f"Query '{query}' took more than 30 seconds: {duration:.2f}s")

    stdout = stdout_bytes.decode('utf-8', errors='replace')
    stderr = stderr_bytes.decode('utf-8', errors='replace')

    if proc.returncode != 0:
        if "error:" in stderr:
            raise Exception(f"Nix search returned error code {proc.returncode}. Stderr: {stderr}")
        else:
            logger.warning(f"Nix search for '{query}' failed with exit code {proc.returncode} but no 'error:' prefix found. Stderr: {stderr.strip()}")
            return {}

    if not stdout.strip():
        return {}

    try:
        return json.loads(stdout)
    except json.JSONDecodeError as e:
        logger.error(f"Failed to parse JSON stdout for query '{query}': {e}")
        raise e
